import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-rsa';
import { Service } from '@nodearch/core';
import { IAuthInfo, IJWT } from '../interfaces.js';
import { KeycloakConfig } from './keycloak.config.js';

// Upper bound on cached realm key sets, since the realm can come from an unverified token.
const MAX_REALM_KEY_SETS = 100;

// Minimum time between JWKS refreshes for one realm when a token names an unknown key id.
const KEY_SET_REFRESH_INTERVAL_MS = 10_000;

interface IRealmKeys {
  client: jwksClient.JwksClient;
  keys: Map<string, string>;
  fetchedAt: number;
  inflight?: Promise<void>;
}

@Service({ export: true })
export class KeycloakAuth {
  realmPattern: RegExp;
  private realmKeys = new Map<string, IRealmKeys>();

  constructor(private keycloakConfig: KeycloakConfig) {
    this.realmPattern = /^[a-zA-Z0-9_-]+$/;
  }

  async auth(token: string, realmName?: string): Promise<IAuthInfo> {
    const decodedToken = this.decodeToken(token);
    const realm = realmName || this.getRealmFromJWT(decodedToken);

    this.validateRealmName(realm);
    this.validateIssuerRealm(decodedToken, realm);

    const jwksUri = `${this.keycloakConfig.hostname}/realms/${realm}/protocol/openid-connect/certs`

    await this.verifyToken(jwksUri, decodedToken, token);
    this.verifyAudience(decodedToken);
    this.verifyClaims(decodedToken);

    return {
      token,
      realm,
      info: decodedToken.payload
    };
  }

  private decodeToken(token: string): IJWT {
    const decoded: IJWT = <IJWT><unknown>jwt.decode(token, { complete: true, json: true });

    if (!decoded || !decoded.header.kid || !decoded.payload.iss) {
      throw new Error('auth token is invalid');
    }

    return decoded;
  }

  private getRealmFromJWT(decodedToken: IJWT) {
    const realmJwtPath = this.keycloakConfig.realmJWTPath;

    let realmName;

    if (typeof realmJwtPath === 'function') {
      realmName = realmJwtPath({...decodedToken});
    }
    else {
      realmName = decodedToken.payload[realmJwtPath];
    }

    if (realmName) return realmName;
    else throw new Error('failed to get realm from token');
  }


  private validateRealmName(realm: string) {
    const matches = realm.match(this.realmPattern);

    if (!matches) throw new Error('invalid realm name pattern');
  }

  /**
   * Keycloak always issues tokens with `iss` = `<frontend-url>/realms/<realm>`.
   * Reject tokens whose issuer realm differs from the realm used to verify them.
   */
  private validateIssuerRealm(decodedToken: IJWT, realm: string) {
    let issuerPath: string;

    try {
      issuerPath = new URL(decodedToken.payload.iss as string).pathname.replace(/\/+$/, '');
    }
    catch {
      throw new Error('auth token is invalid');
    }

    if (!issuerPath.endsWith(`/realms/${realm}`)) {
      throw new Error('auth token issuer does not match realm');
    }
  }

  private getRealmKeys(jwksUri: string): IRealmKeys {
    let entry = this.realmKeys.get(jwksUri);

    if (!entry) {
      if (this.realmKeys.size >= MAX_REALM_KEY_SETS) {
        // Evict the oldest entry so attacker-chosen realms can't grow the cache unbounded.
        this.realmKeys.delete(this.realmKeys.keys().next().value!);
      }

      // Caching and throttling are done here, over the realm's whole key set (see getPublicKey).
      entry = {
        client: jwksClient({ jwksUri, cache: false, rateLimit: false }),
        keys: new Map(),
        fetchedAt: 0
      };

      this.realmKeys.set(jwksUri, entry);
    }

    return entry;
  }

  /**
   * Resolves the public key for `kid` from the realm's cached key set.
   *
   * An unknown `kid` refreshes the whole set, at most once per KEY_SET_REFRESH_INTERVAL_MS
   * per realm. Tokens with made-up key ids can therefore only cause bounded JWKS traffic and
   * can't starve legitimate lookups: every refresh loads all of the realm's current keys,
   * including newly rotated ones.
   */
  private async getPublicKey(jwksUri: string, kid: string): Promise<string> {
    const entry = this.getRealmKeys(jwksUri);

    if (!entry.keys.has(kid)) {
      if (entry.inflight) {
        await entry.inflight;
      }
      else if (Date.now() - entry.fetchedAt >= KEY_SET_REFRESH_INTERVAL_MS) {
        await this.refreshKeys(entry);
      }
    }

    const key = entry.keys.get(kid);

    if (!key) throw new Error('signing key not found');

    return key;
  }

  private refreshKeys(entry: IRealmKeys): Promise<void> {
    if (!entry.inflight) {
      entry.inflight = entry.client.getSigningKeys()
        .then(keys => {
          entry.keys = new Map(keys.map(key => [key.kid, key.getPublicKey()]));
        })
        .finally(() => {
          // Failed fetches are throttled too; the last good key set stays in use.
          entry.fetchedAt = Date.now();
          entry.inflight = undefined;
        });
    }

    return entry.inflight;
  }

  private async verifyToken(jwksUri: string, decodedToken: IJWT, token: string): Promise<IJWT> {
    let publicKey: string;

    try {
      publicKey = await this.getPublicKey(jwksUri, decodedToken.header.kid);
    }
    catch (err: any) {
      throw new Error('cannot verify token ' + err?.message);
    }

    return new Promise((resolve, reject) => {
      jwt.verify(
        token,
        publicKey,
        // Keep RS256 pinned unless the app explicitly configures other algorithms.
        {
          ...this.keycloakConfig.jwtVerify,
          algorithms: this.keycloakConfig.jwtVerify?.algorithms ?? ['RS256'],
          complete: true
        },
        (error: Error | null, decoded: string | jwt.Jwt | jwt.JwtPayload | undefined) => {
          if (error || !decoded) {
            return reject(new Error('cannot verify token ' + error?.message));
          }

          resolve(decoded as IJWT);
        }
      );
    });
  }

  private verifyAudience(decodedToken: IJWT) {
    const accepted = this.keycloakConfig.audience;

    if (accepted === '*') return;

    const { aud, azp } = decodedToken.payload;
    const audiences = Array.isArray(aud) ? aud : aud ? [aud] : [];

    if (!accepted.some(clientId => audiences.includes(clientId) || azp === clientId)) {
      throw new Error('auth token was not issued for this client');
    }
  }

  private verifyClaims(decodedToken: IJWT) {
    if (this.keycloakConfig.claims) {
      for(const claimName in this.keycloakConfig.claims) {
        const claimValueExp = this.keycloakConfig.claims[claimName];
        const tokenClaimValue = (<any>decodedToken.payload)[claimName];
        let result: boolean = false;

        if (typeof claimValueExp === 'function') {
          result = claimValueExp(tokenClaimValue);
        }
        else if(tokenClaimValue !== claimValueExp) {
          result = false;
        }
        else {
          result = true;
        }

        if (!result) {
          throw new Error('invalid token claims');
        }
      }
    }
  }
}