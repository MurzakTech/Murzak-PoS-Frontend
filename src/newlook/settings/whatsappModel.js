import { SAVED_SECRET } from '../../api/whatsappApi';

/**
 * WhatsApp settings (Settings, Till and payments): the values of the form, what is missing, and how the status reads. The
 * keys live on the server; a saved key comes back as "***" and sending "***" back leaves it as it was.
 */

export const WHATSAPP_DEFAULTS = {
  enabled: 0,
  phone_number_id: '',
  business_account_id: '',
  access_token: '',
  app_secret: '',
  send_receipts: 0,
  send_reminders: 0,
  send_order_updates: 0,
  auto_reply: 1,
  reminder_first_after_days: 1,
  reminder_repeat_days: 7,
  reminder_max: 3,
  reminder_min_amount: 0,
  send_hour: 9,
  payment_instructions: '',
  template_language: 'en',
  template_receipt: 'murzak_receipt',
  template_reminder: 'murzak_payment_reminder',
  template_order_update: 'murzak_order_update',
};

export const SECRET_FIELDS = ['access_token', 'app_secret'];

const NUMBER_FIELDS = ['enabled', 'send_receipts', 'send_reminders', 'send_order_updates', 'auto_reply', 'reminder_first_after_days', 'reminder_repeat_days', 'reminder_max', 'reminder_min_amount', 'send_hour'];

/** The form's values from what the server holds, with the defaults for anything it does not have */
export const fromServer = (data) => {
  const out = { ...WHATSAPP_DEFAULTS };
  if (!data) return out;
  Object.keys(WHATSAPP_DEFAULTS).forEach((key) => {
    if (data[key] !== undefined && data[key] !== null) out[key] = data[key];
  });
  return out;
};

/** Which keys the server already holds (so the form can say "Saved" and not ask for them again) */
export const savedSecrets = (data) => Object.fromEntries(SECRET_FIELDS.map((key) => [key, Boolean(data) && data[key] === SAVED_SECRET]));

/** What the status chip says: notSetUp (no number or keys yet), off or on */
export const statusOf = (settings) => {
  if (!settings) return 'notSetUp';
  if (!settings.phone_number_id || settings.access_token !== SAVED_SECRET) return 'notSetUp';
  return Number(settings.enabled) ? 'on' : 'off';
};

const digits = /^\d+$/;
// A whole number, or NaN for an empty box or anything else: Number('') is 0, which would pass as midnight
const wholeNumber = (value) => (digits.test(String(value === undefined || value === null ? '' : value).trim()) ? Number(value) : NaN);
const templateName = /^[a-z0-9_]*$/;
const has = (values, key) => String(values[key] === undefined || values[key] === null ? '' : values[key]).trim() !== '';

/** What is wrong with the form: { field: 'key into the words' }. Empty when it can be saved. */
export const problems = (values) => {
  const found = {};
  const on = Boolean(Number(values.enabled));
  if (on && !has(values, 'phone_number_id')) found.phone_number_id = 'phoneIdMissing';
  else if (has(values, 'phone_number_id') && !digits.test(String(values.phone_number_id).trim())) found.phone_number_id = 'numberWrong';
  if (has(values, 'business_account_id') && !digits.test(String(values.business_account_id).trim())) found.business_account_id = 'numberWrong';
  if (on && !has(values, 'access_token')) found.access_token = 'tokenMissing';
  if (on && !has(values, 'app_secret')) found.app_secret = 'secretMissing';
  const hour = wholeNumber(values.send_hour);
  if (!(hour >= 0 && hour <= 23)) found.send_hour = 'hourWrong';
  const most = wholeNumber(values.reminder_max);
  if (!(most >= 1 && most <= 10)) found.reminder_max = 'maxWrong';
  const every = wholeNumber(values.reminder_repeat_days);
  if (!(every >= 1)) found.reminder_repeat_days = 'repeatWrong';
  ['template_receipt', 'template_reminder', 'template_order_update'].forEach((key) => {
    if (!templateName.test(String(values[key] || '').trim())) found[key] = 'templateWrong';
  });
  return found;
};

/** What is sent to the server: numbers as numbers, text trimmed. A saved key stays "***", which the server keeps as it was. */
export const toSave = (values) => {
  const out = {};
  Object.keys(WHATSAPP_DEFAULTS).forEach((key) => {
    const value = values[key];
    if (NUMBER_FIELDS.includes(key)) out[key] = Number(value) || 0;
    else out[key] = typeof value === 'string' ? value.trim() : value;
  });
  return out;
};

/** Who a message was to or from, for the message list: the customer's name when the server knows it, else the number */
export const whoOf = (message) => message.party_name || message.phone || '';
