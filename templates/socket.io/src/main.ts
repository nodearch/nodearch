import { App, LogLevel } from '@nodearch/core';
import { SocketIOApp, SocketIOServerProvider } from '@nodearch/socket.io';
import { SocketIOAdminUIApp, getSocketAdminUiUrl } from '@nodearch/socket.io-admin-ui';
import { ExpressApp, HttpServerProvider } from '@nodearch/express';


export default class SocketIOTemplate extends App {
  constructor() {
    super({
      components: {
        url: new URL('components', import.meta.url)
      },
      logs: {
        logLevel: LogLevel.Debug,
        prefix: 'SocketIO App'
      },
      extensions: [
        // The admin UI exposes every connected socket (including handshake headers and
        // cookies), so it is only enabled when basic-auth credentials are configured.
        // SOCKET_ADMIN_PASSWORD_HASH must be a bcrypt hash, not the plain password.
        new SocketIOAdminUIApp({
          server: SocketIOServerProvider,
          enable: !!(process.env.SOCKET_ADMIN_USERNAME && process.env.SOCKET_ADMIN_PASSWORD_HASH),
          options: {
            auth: {
              type: 'basic',
              username: process.env.SOCKET_ADMIN_USERNAME ?? '',
              password: process.env.SOCKET_ADMIN_PASSWORD_HASH ?? ''
            },
            mode: 'production'
          }
        }),
        new SocketIOApp({
          httpServer: HttpServerProvider
        }),
        new ExpressApp({
          static: [
            {
              filePath: getSocketAdminUiUrl(),
              httpPath: '/socket-admin'
            }
          ]
        })
      ]
    });
  }
}