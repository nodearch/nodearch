import Joi from 'joi';
import { Middleware, IMiddleware, BadRequest } from '@nodearch/express';
import { IJoiSchemaKeys, JoiSchema } from '../interfaces.js';
import { JoiExpressConfig } from './joi-express.config.js';

const REQUEST_PARTS = ['body', 'params', 'query', 'headers'] as const;
type RequestPart = typeof REQUEST_PARTS[number];


@Middleware({ export: true })
export class ValidationMiddleware implements IMiddleware<JoiSchema> {
  
  constructor(
    private readonly config: JoiExpressConfig
  ) {}

  async handler(data: { args: any, options: JoiSchema }) {
    const req = data.args.req;
    const parts = this.getSchemaParts(data.options);

    const objectToValidate: Record<RequestPart, any> = {
      body: req.body,
      params: req.params,
      query: req.query,
      headers: req.headers,
    };

    // Only validate the request parts the schema describes, so stripping unknown keys
    // never wipes a whole part (e.g. headers) the route didn't define a schema for.
    const input = parts
      ? Object.fromEntries(parts.map(part => [part, objectToValidate[part]]))
      : objectToValidate;

    let result: any;

    try {
      result = Joi.attempt(input, data.options, this.config.joiOptions);
    }
    catch(err: any) {
      throw new BadRequest(err.message, err.details);
    }

    for (const part of parts ?? REQUEST_PARTS) {
      if (!(part in result)) continue;

      if (part === 'headers') {
        // Headers are merged, not replaced: undeclared headers (Authorization, cookies, ...)
        // must stay available to the rest of the pipeline.
        req.headers = { ...req.headers, ...result.headers };
      }
      else {
        req[part] = result[part];
      }
    }
  }

  private getSchemaParts(schema: JoiSchema): RequestPart[] | undefined {
    const description: any = schema.describe();

    if (description.type !== 'object' || !description.keys) {
      return undefined;
    }

    return REQUEST_PARTS.filter(part => part in description.keys);
  }
}