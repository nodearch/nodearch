import Joi from 'joi';
import { Middleware, IMiddleware, BadRequest } from '@nodearch/express';
import { JoiSchema } from '../interfaces.js';
import { JoiExpressConfig } from './joi-express.config.js';

const REQUEST_PARTS = ['body', 'params', 'query', 'headers'] as const;


@Middleware({ export: true })
export class ValidationMiddleware implements IMiddleware<JoiSchema> {

  private readonly rootSchemas = new WeakMap<JoiSchema, Joi.Schema>();

  constructor(
    private readonly config: JoiExpressConfig
  ) {}

  async handler(data: { args: any, options: JoiSchema }) {
    const req = data.args.req;

    const objectToValidate = {
      body: req.body,
      params: req.params,
      query: req.query,
      headers: req.headers,
    };

    let result: any;

    try {
      result = Joi.attempt(objectToValidate, this.getRootSchema(data.options), this.config.joiOptions);
    }
    catch(err: any) {
      throw new BadRequest(err.message, err.details);
    }

    for (const part of REQUEST_PARTS) {
      if (part === 'headers') {
        // Headers are merged, never replaced or cleared: undeclared headers (Authorization,
        // cookies, ...) must stay available to the rest of the pipeline.
        if (result.headers) {
          req.headers = { ...req.headers, ...result.headers };
        }
      }
      else {
        // Undeclared parts pass through unchanged (the root allows unknown keys), so a part
        // missing from the result was explicitly removed by the schema, e.g. `.strip()`.
        req[part] = result[part];
      }
    }
  }

  /**
   * The root keys of a route schema are request parts, not user data: allow undeclared ones
   * so `stripUnknown` never removes a whole part (e.g. headers) the route didn't describe.
   * Validating the full object keeps parts added conditionally (e.g. via a root `.when()`).
   */
  private getRootSchema(schema: JoiSchema): Joi.Schema {
    let rootSchema = this.rootSchemas.get(schema);

    if (!rootSchema) {
      rootSchema = schema.type === 'object' ? (schema as unknown as Joi.ObjectSchema).unknown(true) : schema;
      this.rootSchemas.set(schema, rootSchema);
    }

    return rootSchema;
  }
}
