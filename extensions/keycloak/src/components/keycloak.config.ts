import { Config, ConfigManager } from '@nodearch/core';
import { VerifyOptions } from 'jsonwebtoken';
import { IJWT } from '../interfaces.js';

@Config()
export class KeycloakConfig {

  clientId: string;
  audience: string[] | '*';
  hostname: string;
  issuer: string;
  jwtVerify: VerifyOptions;
  claims?: {
    [key: string]: string | number | boolean | { (value: any): boolean };
  };
  realmJWTPath: string | { (decodedToken: IJWT): string };

  constructor(config: ConfigManager) {

    const explicitClientId = config.env<string | undefined>({
      external: 'clientId',
      required: false
    });

    this.clientId = explicitClientId ?? 'master';

    this.audience = this.resolveAudience(
      config.env<string | string[] | undefined>({ external: 'audience', required: false }),
      explicitClientId
    );

    this.hostname = this.formatHostName(
      config.env({
        defaults: {
          all: 'http://localhost:8080'
        },
        external: 'hostname'
      })
    );

    this.issuer = this.formatHostName(
      config.env({
        defaults: {
          all: this.hostname
        },
        external: 'issuer'
      })
    );

    this.realmJWTPath = config.env({
      defaults: { all: 'realm' },
      external: 'realmJWTPath'
    });


    this.jwtVerify = config.env({
      defaults: { all: { algorithms: ['RS256'] } },
      external: 'jwtVerify'
    });

    this.claims = config.env({
      required: false,
      external: 'claims'
    })
  }

  /**
   * Tokens are bound to the client(s) they were issued for (`aud` or `azp`), so a token minted
   * for another client in the same realm is not accepted. Fails closed at startup when nothing
   * is configured.
   */
  private resolveAudience(audience: string | string[] | undefined, clientId: string | undefined): string[] | '*' {
    if (audience === '*') return '*';

    if (audience !== undefined) {
      const list = Array.isArray(audience) ? audience : [audience];

      if (!list.length || list.some(x => typeof x !== 'string' || !x)) {
        throw new Error('Keycloak config: "audience" must be a client id, a non-empty list of client ids, or "*".');
      }

      return list;
    }

    if (clientId) return [clientId];

    throw new Error(
      'Keycloak config: set "clientId" (or "audience": a client id or list of client ids) so only tokens ' +
      'issued for your client(s) are accepted (matched against the token\'s "aud" or "azp"). ' +
      'Use "audience": "*" to accept tokens issued to any client in the realm.'
    );
  }

  private formatHostName(hostname: string) {
    const url = new URL(hostname);

    if (url.origin === 'null') {
      throw new Error('Invalid Keycloak URL => ' + hostname);
    }

    return (url.href.charAt(url.href.length - 1) === '/') ? url.href.slice(0, -1) : url.href;
  }
}