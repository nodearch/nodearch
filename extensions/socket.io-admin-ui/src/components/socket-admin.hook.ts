import { AppContext, Hook, IHook, Logger } from '@nodearch/core';
import { SocketIOAdminUIConfig } from './socket-admin.config.js';
import { instrument } from '@socket.io/admin-ui';


@Hook({ export: true })
export class SocketAdminHook implements IHook {
  
  constructor(
    private readonly appContext: AppContext,
    private readonly config: SocketIOAdminUIConfig,
    private readonly logger: Logger
  ) {}

  async onStart() {
    if (!this.config.enable) return;

    const serverProvider = this.appContext.getContainer().get(this.config.server);
  
    if (!serverProvider) throw new Error('Socket.IO Server Provider not found. Admin UI cannot be started.');

    this.assertAuthConfigured();

    this.logger.info('Enabling Socket.IO Admin UI');

    const io = serverProvider.get();
    
    instrument(io, this.config.options);
  }

  /**
   * Fails closed: the admin UI only starts with basic auth configured, or with an explicit
   * `auth: false` outside production (logged as a warning).
   */
  private assertAuthConfigured() {
    const auth = this.config.options?.auth;

    if (auth === undefined) {
      throw new Error(
        'Socket.IO Admin UI is enabled without authentication. Set options.auth to ' +
        "{ type: 'basic', username, password: '<bcrypt hash>' }, or set options.auth to false " +
        'explicitly for local development only.'
      );
    }

    if (auth === false) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Socket.IO Admin UI cannot run with auth: false when NODE_ENV=production.');
      }

      this.logger.warn('Socket.IO Admin UI is running WITHOUT authentication (auth: false). Do not expose it outside local development.');
    }
  }
}