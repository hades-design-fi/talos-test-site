/**
 * PROJECT FORM REGISTRY – the forms whose payload a backend receives, by form id.
 * apps-script/Site.js declares which form it serves (SITE.formId); the unit test
 * apps-script/site-sync.test.ts checks that its fields mirror the spec registered here.
 *
 * STARTER: the Hermes contact form (backed by apps-script/Site.js) and the example advanced
 * inquiry form. Replace with the customer's forms.
 */
import { contactForm } from './core/forms/presets'
import type { FormSpec } from './core/forms/types'
import { inquiryForm } from './examples/multipage/inquiry-form'

export const forms: Record<string, FormSpec> = {
  contact: contactForm('fi'),
  inquiry: inquiryForm('fi'),
}
