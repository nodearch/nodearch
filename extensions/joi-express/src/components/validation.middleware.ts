import Joi from 'joi';
import { Middleware, IMiddleware, BadRequest } from '@nodearch/express';
import { JoiSchema } from '../interfaces.js';
import { JoiExpressConfig } from './joi-express.config.js';

const REQUEST_PARTS = ['body', 'params', 'query', 'headers'] as const;

interface IPreparedSchema {
  schema: Joi.Schema;
  /**
   * True when undeclared request parts are guaranteed to survive validation, so a part
   * missing from the result was explicitly removed by the schema (e.g. `.strip()`).
   */
  keepsUndeclaredParts: boolean;
  /** Header names the schema declares, when it can be determined. */
  declaredHeaders: string[];
}


@Middleware({ export: true })
export class ValidationMiddleware implements IMiddleware<JoiSchema> {

  private readonly prepared = new WeakMap<JoiSchema, IPreparedSchema>();

  constructor(
    private readonly config: JoiExpressConfig
  ) {}

  async handler(data: { args: any, options: JoiSchema }) {
    const req = data.args.req;
    const { schema, keepsUndeclaredParts, declaredHeaders } = this.prepare(data.options);

    const objectToValidate = {
      body: req.body,
      params: req.params,
      query: req.query,
      headers: req.headers,
    };

    let result: any;

    try {
      result = Joi.attempt(objectToValidate, schema, this.config.joiOptions);
    }
    catch(err: any) {
      throw new BadRequest(err.message, err.details);
    }

    for (const part of REQUEST_PARTS) {
      if (part === 'headers') {
        if (result.headers) {
          // Merged, never replaced: undeclared headers (Authorization, cookies, ...) must stay
          // available downstream, but declared headers the schema removed must not come back.
          const headers = { ...req.headers, ...result.headers };

          for (const name of declaredHeaders) {
            if (!(name in result.headers)) {
              delete headers[name];
              delete headers[name.toLowerCase()];
            }
          }

          req.headers = headers;
        }
      }
      else if (part in result) {
        req[part] = result[part];
      }
      else if (keepsUndeclaredParts) {
        // Undeclared parts are kept by the root schema, so this part was explicitly stripped.
        req[part] = undefined;
      }
      // Otherwise (composite root such as alternatives / any().when(), or a root with its own
      // unknown-key rule) leave the part untouched rather than guess.
    }
  }

  /**
   * The root keys of a route schema are request parts, not user data. For a plain object root
   * with no explicit unknown-key rule, allow undeclared parts so `stripUnknown` never removes a
   * whole part (e.g. headers) the route didn't describe. Validating the full object keeps parts
   * added conditionally (e.g. via a root `.when()`). An explicit root rule is respected as is.
   */
  private prepare(schema: JoiSchema): IPreparedSchema {
    let prepared = this.prepared.get(schema);

    if (!prepared) {
      const isObjectRoot = schema.type === 'object';
      const hasExplicitRule = isObjectRoot && schema.$_getFlag('unknown') !== undefined;
      const keepsUndeclaredParts = isObjectRoot && !hasExplicitRule;

      prepared = {
        schema: keepsUndeclaredParts ? (schema as unknown as Joi.ObjectSchema).unknown(true) : schema,
        keepsUndeclaredParts,
        declaredHeaders: this.getDeclaredHeaders(schema)
      };

      this.prepared.set(schema, prepared);
    }

    return prepared;
  }

  private getDeclaredHeaders(schema: JoiSchema): string[] {
    try {
      const keys = (schema as unknown as Joi.ObjectSchema).extract('headers').describe().keys;
      return keys ? Object.keys(keys) : [];
    }
    catch {
      return [];
    }
  }
}
