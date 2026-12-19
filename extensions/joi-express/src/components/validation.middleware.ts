import Joi from 'joi';
import { Middleware, IMiddleware, BadRequest } from '@nodearch/express';
import { JoiSchema } from '../interfaces.js';
import { JoiExpressConfig } from './joi-express.config.js';

const VALUE_PARTS = ['body', 'params', 'query'] as const;

function hasOwn(obj: unknown, key: string): boolean {
  return !!obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);
}


@Middleware({ export: true })
export class ValidationMiddleware implements IMiddleware<JoiSchema> {

  constructor(
    private readonly config: JoiExpressConfig
  ) {}

  async handler(data: { args: any, options: JoiSchema }) {
    const req = data.args.req;
    const schema = data.options;
    const prefs = this.config.joiOptions ?? {};

    const objectToValidate = {
      body: req.body,
      params: req.params,
      query: req.query,
      headers: req.headers,
    };

    let result: any;

    try {
      // The route schema is validated exactly as written (its own unknown-key rules apply).
      result = Joi.attempt(objectToValidate, schema, prefs);
    }
    catch(err: any) {
      throw new BadRequest(err.message, err.details);
    }

    const unstripped = this.validateWithoutStripping(objectToValidate, schema, prefs, result);

    for (const part of VALUE_PARTS) {
      if (hasOwn(result, part)) {
        req[part] = result[part];
      }
      else if (unstripped && !hasOwn(unstripped, part)) {
        // Removed even without unknown-key stripping: treated as an explicit removal. params and
        // query are reset to empty objects (never undefined) so keyed lookups downstream can't
        // crash, e.g. when a schema forces stripping through its own preferences.
        req[part] = part === 'body' ? undefined : {};
      }
      // Otherwise it was only removed as an undeclared part: leave it as sent.
    }

    if (hasOwn(result, 'headers')) {
      req.headers = this.mergeHeaders(req.headers, result.headers, unstripped?.headers);
    }
  }

  /**
   * Re-validates without unknown-key stripping, to tell parts/headers the schema removes on
   * purpose (`.strip()`, in any branch of a composite or conditional schema) from ones that
   * were merely undeclared.
   *
   * Keeping unknown keys can make this pass fail where the real one succeeded (e.g. an
   * extra field breaking `.max()`). Joi still returns the processed value with `.strip()`
   * removals applied, and every key is processed (abortEarly: false), so that value is used
   * either way: a failed replay must not undo deliberate removals.
   */
  private validateWithoutStripping(value: object, schema: JoiSchema, prefs: Joi.ValidationOptions, stripped: any): any {
    if (!prefs.stripUnknown) {
      return stripped;
    }

    return schema.validate(value, { ...prefs, stripUnknown: false, allowUnknown: true, abortEarly: false }).value;
  }

  /**
   * Builds the downstream headers: validated values win, undeclared headers (Authorization,
   * cookies, ...) are kept as sent, and headers the schema strips on purpose are removed.
   */
  private mergeHeaders(original: Record<string, any>, validated: any, unstripped: any): Record<string, any> {
    const headers: Record<string, any> = {};

    for (const name of Object.keys(original)) {
      if (hasOwn(validated, name)) {
        headers[name] = validated[name];
      }
      else if (!unstripped || hasOwn(unstripped, name)) {
        headers[name] = original[name];
      }
      // else: explicitly stripped by the schema, drop it
    }

    if (validated && typeof validated === 'object') {
      for (const name of Object.keys(validated)) {
        if (!hasOwn(headers, name)) headers[name] = validated[name];
      }
    }

    return headers;
  }
}
