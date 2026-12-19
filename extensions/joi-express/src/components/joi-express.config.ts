import { Config, ConfigManager } from '@nodearch/core';
import { IJoiExpressAppOptions } from '../interfaces.js';
import Joi from 'joi';


// Unknown keys are accepted but removed, so undeclared fields (isAdmin, ownerId, ...) never
// reach controllers (mass assignment). Set stripUnknown: false explicitly to opt out.
const DEFAULT_JOI_OPTIONS: Joi.ValidationOptions = {
  allowUnknown: true,
  abortEarly: false,
  stripUnknown: { objects: true }
};

@Config()
export class JoiExpressConfig implements IJoiExpressAppOptions {
  
  joiOptions?: Joi.ValidationOptions;

  constructor(config: ConfigManager) {
    const appOptions = config.env<Joi.ValidationOptions | undefined>({
      external: 'joiOptions',
      required: false
    });

    // App options are merged over the defaults (not substituted for them), so passing e.g.
    // { abortEarly: true } doesn't silently turn unknown-key stripping off.
    this.joiOptions = { ...DEFAULT_JOI_OPTIONS, ...appOptions };
  }
}
