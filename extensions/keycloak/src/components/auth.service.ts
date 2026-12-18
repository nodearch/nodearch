import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-rsa';
import { Service } from '@nodearch/core';
import { IAuthInfo, IJWT } from '../interfaces.js';
import { KeycloakConfig } from './keycloak.config.js';

// Upper bound on cached JWKS clients, since the realm can come from an unverified token.
const MAX_JWKS_CLIENTS = 100;

@Service({ export: true })
export class KeycloakAuth {
  realmPattern: RegExp;
  private jwksClients = new Map<string, jwksClient.JwksClient>();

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

  private getJwksClient(jwksUri: string): jwksClient.JwksClient {
    let client = this.jwksClients.get(jwksUri);

    if (!client) {
      if (this.jwksClients.size >= MAX_JWKS_CLIENTS) {
        // Evict the oldest entry so attacker-chosen realms can't grow the cache unbounded.
        this.jwksClients.delete(this.jwksClients.keys().next().value!);
      }

      client = jwksClient({
        jwksUri,
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 10
      });

      this.jwksClients.set(jwksUri, client);
    }

    return client;
  }


  private async verifyToken(jwksUri: string, decodedToken: IJWT, token: string): Promise<IJWT> {
    return new Promise((resolve, reject) => {
      const client = this.getJwksClient(jwksUri);

      client.getSigningKey(decodedToken.header.kid, (err: Error | null, key: jwksClient.SigningKey | undefined) => {
        if (err || !key) {
          return reject(new Error('cannot verify token ' + err?.message));
        }

        jwt.verify(
          token,
          key.getPublicKey(),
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
            else if (!decoded) {
              reject(new Error('invalid token'));
            }

            resolve(decoded as IJWT);
          }
        );
      });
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