import axiosInstance from './axiosInstance';
import {
  SAVED_SECRET,
  getWhatsAppSettings,
  listWhatsAppMessages,
  previewReminders,
  saveWhatsAppSettings,
  sendReceipt,
  sendReminder,
  testWhatsApp,
} from './whatsappApi';

jest.mock('./axiosInstance', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

const WA = 'murzak_pos.api.whatsapp_api';
const reply = (body) => ({ data: { message: body } });

beforeEach(() => {
  jest.resetAllMocks();
});

describe('reading', () => {
  it('asks for the settings of one business and returns the data', async () => {
    axiosInstance.get.mockResolvedValue(reply({ success: true, data: { company: 'Shop A', phone_number_id: '111' } }));
    await expect(getWhatsAppSettings('Shop A')).resolves.toEqual({ company: 'Shop A', phone_number_id: '111' });
    expect(axiosInstance.get).toHaveBeenCalledWith(`${WA}.get_whatsapp_settings`, { params: { company: 'Shop A' } });
  });

  it('asks who would be reminded, and sends nothing', async () => {
    axiosInstance.get.mockResolvedValue(reply({ success: true, data: { send: [], skipped: [] } }));
    await expect(previewReminders('Shop A')).resolves.toEqual({ send: [], skipped: [] });
    expect(axiosInstance.post).not.toHaveBeenCalled();
  });

  it('lists the recent messages, with a limit', async () => {
    axiosInstance.get.mockResolvedValue(reply({ success: true, data: [{ name: 'M1' }] }));
    await expect(listWhatsAppMessages('Shop A', 5)).resolves.toEqual([{ name: 'M1' }]);
    expect(axiosInstance.get).toHaveBeenCalledWith(`${WA}.list_whatsapp_messages`, { params: { company: 'Shop A', limit: 5 } });
  });
});

describe('writing', () => {
  it('saves the settings as they are, and a saved key stays "***"', async () => {
    axiosInstance.post.mockResolvedValue(reply({ success: true, data: { access_token: SAVED_SECRET } }));
    const settings = { phone_number_id: '111', access_token: SAVED_SECRET };
    await expect(saveWhatsAppSettings('Shop A', settings)).resolves.toEqual({ access_token: '***' });
    expect(axiosInstance.post).toHaveBeenCalledWith(`${WA}.save_whatsapp_settings`, { company: 'Shop A', settings });
  });

  it('tests the connection, and sends a test message only when given a phone', async () => {
    axiosInstance.post.mockResolvedValue(reply({ success: true, message: 'WhatsApp is connected.' }));
    await expect(testWhatsApp('Shop A')).resolves.toEqual({ success: true, message: 'WhatsApp is connected.' });
    await testWhatsApp('Shop A', '0712345678');
    expect(axiosInstance.post).toHaveBeenNthCalledWith(1, `${WA}.test_whatsapp`, { company: 'Shop A', phone_number: undefined });
    expect(axiosInstance.post).toHaveBeenNthCalledWith(2, `${WA}.test_whatsapp`, { company: 'Shop A', phone_number: '0712345678' });
  });

  it('sends one reminder and one receipt', async () => {
    axiosInstance.post.mockResolvedValue(reply({ success: true, message: 'Sent on WhatsApp.' }));
    await sendReminder('Shop A', 'CUST-1');
    await sendReceipt('Sales Invoice', 'ACC-1');
    expect(axiosInstance.post).toHaveBeenNthCalledWith(1, `${WA}.send_reminder`, { company: 'Shop A', customer: 'CUST-1' });
    expect(axiosInstance.post).toHaveBeenNthCalledWith(2, `${WA}.send_receipt`, { doctype: 'Sales Invoice', name: 'ACC-1' });
  });
});

describe('when something goes wrong', () => {
  it('turns a refusal from the server into an error with its words and keeps the reply', async () => {
    axiosInstance.post.mockResolvedValue(reply({ success: false, message: 'This customer asked not to get WhatsApp messages.' }));
    await expect(sendReminder('Shop A', 'CUST-1')).rejects.toMatchObject({
      message: expect.stringContaining('asked not to get'),
      body: { success: false },
    });
  });

  it('turns a failed request into an error a person can read', async () => {
    axiosInstance.get.mockRejectedValue(new Error('Network Error'));
    await expect(getWhatsAppSettings('Shop A')).rejects.toBeInstanceOf(Error);
  });
});
