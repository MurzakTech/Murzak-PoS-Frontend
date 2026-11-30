import axiosInstance from './axiosInstance';
import { friendlyErrorMessage, humanizeMessage } from '../utils/friendlyError';

/**
 * WhatsApp: the settings screen and the buttons that send a message now.
 *
 * Every business connects its own WhatsApp Business number on the server (Settings > Till and payments > WhatsApp). The
 * access token and the app secret never come back to the browser: the server returns "***" for a saved one, and sending
 * "***" back leaves it unchanged.
 */

const WHATSAPP = 'murzak_pos.api.whatsapp_api';

export const SAVED_SECRET = '***';

// Frappe wraps return values in { message }. Our endpoints answer { success, message, data }.
const call = async (method, data = {}, { get = false } = {}) => {
  let response;
  try {
    response = get ? await axiosInstance.get(method, { params: data }) : await axiosInstance.post(method, data);
  } catch (error) {
    const err = new Error(friendlyErrorMessage(error));
    if (error.isRefusal) err.body = error.response?.data?.message ?? error.response?.data;
    throw err;
  }
  const body = response.data?.message ?? response.data;
  if (body && body.success === false) {
    const err = new Error(humanizeMessage(body.message, 'WhatsApp refused the request.'));
    err.body = body;
    throw err;
  }
  return body;
};

/** The settings, the webhook address and the verify token (the keys come back as "***" or empty). */
export const getWhatsAppSettings = async (company) => (await call(`${WHATSAPP}.get_whatsapp_settings`, { company }, { get: true })).data;

/** Save the settings. A key sent as "***" or empty stays as it was saved. Returns the settings as the server now holds them. */
export const saveWhatsAppSettings = async (company, settings) => (await call(`${WHATSAPP}.save_whatsapp_settings`, { company, settings })).data;

/** Prove the connection, and send WhatsApp's own hello message to a phone when one is given. Resolves to { message, data }. */
export const testWhatsApp = (company, phoneNumber) => call(`${WHATSAPP}.test_whatsapp`, { company, phone_number: phoneNumber || undefined });

/** Who the next reminder run would message, and who it would leave out and why. Sends nothing. { send, skipped } */
export const previewReminders = async (company) => (await call(`${WHATSAPP}.preview_reminders`, { company }, { get: true })).data;

/** The business's recent WhatsApp messages, newest first. */
export const listWhatsAppMessages = async (company, limit = 20) => (await call(`${WHATSAPP}.list_whatsapp_messages`, { company, limit }, { get: true })).data;

/** Remind one customer of everything they owe, now. */
export const sendReminder = (company, customer) => call(`${WHATSAPP}.send_reminder`, { company, customer });

/** Send one sale's receipt to its customer now. doctype is "Sales Invoice" or "POS Invoice". */
export const sendReceipt = (doctype, name) => call(`${WHATSAPP}.send_receipt`, { doctype, name });
