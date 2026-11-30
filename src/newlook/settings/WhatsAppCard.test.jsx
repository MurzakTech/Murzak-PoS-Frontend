/**
 * Settings, Till and payments: the WhatsApp card. Keys are password boxes and a saved key is never shown; switching on needs the
 * keys; "Who would be reminded?" explains each customer and sends nothing; the two values Meta needs are shown; only the owner
 * sees it.
 */
import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { AccessProvider } from '../access/AccessProvider';
import WhatsAppCard from './WhatsAppCard';
import { getMyAccess } from '../../api/accessApi';

jest.mock('../../api/accessApi', () => ({ getMyAccess: jest.fn() }));

const SAVED = {
  company: 'Shop A',
  enabled: 1,
  phone_number_id: '111222333',
  business_account_id: '',
  access_token: '***',
  app_secret: '***',
  send_receipts: 0,
  send_reminders: 1,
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
  webhook_url: 'https://shop.example/api/method/murzak_pos.api.whatsapp_api.whatsapp_webhook?t=abc',
  verify_token: 'verify-me',
};
const EMPTY = { ...SAVED, enabled: 0, phone_number_id: '', access_token: '', app_secret: '', send_reminders: 0 };

const show = (props = {}, tier = 'owner') => {
  getMyAccess.mockResolvedValue({ tier, can: {} });
  const store = configureStore({ reducer: { auth: () => ({ user: { company: 'Shop A' } }) } });
  const fns = {
    load: jest.fn().mockResolvedValue(SAVED),
    save: jest.fn().mockResolvedValue(SAVED),
    test: jest.fn().mockResolvedValue({ message: 'WhatsApp is connected.' }),
    preview: jest.fn().mockResolvedValue({ send: [], skipped: [] }),
    messages: jest.fn().mockResolvedValue([]),
    ...props,
  };
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AccessProvider userKey="amina">
          <WhatsAppCard {...fns} />
        </AccessProvider>
      </MemoryRouter>
    </Provider>
  );
  return fns;
};

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('WhatsApp card', () => {
  test('keys are password boxes, and a saved key is never shown', async () => {
    show();
    const token = await screen.findByLabelText('Access token');
    expect(token).toHaveAttribute('type', 'password');
    expect(token).toHaveValue('');
    expect(screen.getByLabelText('App secret')).toHaveAttribute('type', 'password');
    expect(screen.queryByDisplayValue('***')).not.toBeInTheDocument();
    expect(screen.getAllByText('Saved. Type a new one only to replace it.').length).toBe(2);
  });

  test('saving with saved keys leaves them as they were (the server keeps "***")', async () => {
    const { save } = show();
    await screen.findByLabelText('Access token');
    userEvent.click(screen.getByRole('button', { name: 'Save WhatsApp settings' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [company, sent] = save.mock.calls[0];
    expect(company).toBe('Shop A');
    expect(sent.access_token).toBe('***');
    expect(sent.app_secret).toBe('***');
    expect(sent.send_hour).toBe(9);
    expect(await screen.findByText(/Saved\. Press Test WhatsApp/)).toBeInTheDocument();
  });

  test('a new key is sent as typed', async () => {
    const { save } = show();
    userEvent.type(await screen.findByLabelText('Access token'), 'EAAB123');
    userEvent.click(screen.getByRole('button', { name: 'Save WhatsApp settings' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][1].access_token).toBe('EAAB123');
  });

  test('switching on without the number and the keys is refused in words, and nothing is sent', async () => {
    const { save } = show({ load: jest.fn().mockResolvedValue(EMPTY) });
    userEvent.click(await screen.findByRole('switch', { name: 'WhatsApp is on' }));
    userEvent.click(screen.getByRole('button', { name: 'Save WhatsApp settings' }));
    expect(await screen.findByText('Enter the phone number ID.')).toBeInTheDocument();
    expect(screen.getByText('Enter the access token.')).toBeInTheDocument();
    expect(screen.getByText('Enter the app secret.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  test('a business that has not set up yet can save half way and come back', async () => {
    const { save } = show({ load: jest.fn().mockResolvedValue(EMPTY) });
    userEvent.type(await screen.findByLabelText('Phone number ID'), '111222333');
    userEvent.click(screen.getByRole('button', { name: 'Save WhatsApp settings' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][1].enabled).toBe(0);
  });

  test('the status says what state it is in', async () => {
    show();
    expect(await screen.findByText('On')).toBeInTheDocument();
  });

  test('the two values Meta needs are shown to copy, and cannot be edited', async () => {
    show();
    const webhook = await screen.findByLabelText('Webhook address');
    expect(webhook).toHaveValue(SAVED.webhook_url);
    expect(webhook).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Verify token')).toHaveValue('verify-me');
  });

  test('the reminder schedule shows only when reminders are on', async () => {
    show({ load: jest.fn().mockResolvedValue({ ...SAVED, send_reminders: 0 }) });
    await screen.findByLabelText('Access token');
    expect(screen.queryByLabelText('Then every (days)')).not.toBeInTheDocument();
    userEvent.click(screen.getByRole('switch', { name: 'Remind customers of overdue balances' }));
    expect(screen.getByLabelText('Then every (days)')).toHaveValue('7');
    expect(screen.getByLabelText('At most (reminders for one overdue balance)')).toHaveValue('3');
  });

  test('a schedule the server would refuse is refused here in words', async () => {
    const { save } = show();
    const hour = await screen.findByLabelText('Send from hour (0 to 23)');
    userEvent.clear(hour);
    userEvent.type(hour, '25');
    userEvent.click(screen.getByRole('button', { name: 'Save WhatsApp settings' }));
    expect(await screen.findByText('Enter an hour from 0 to 23.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  test('Test WhatsApp shows what the server says, and a failure is shown as one', async () => {
    const { test: check } = show();
    userEvent.click(await screen.findByRole('button', { name: 'Test WhatsApp' }));
    expect(await screen.findByText('WhatsApp is connected.')).toBeInTheDocument();
    expect(check).toHaveBeenCalledWith('Shop A', undefined);
  });

  test('a failed test says why', async () => {
    show({ test: jest.fn().mockRejectedValue(new Error('WhatsApp: Error validating access token')) });
    userEvent.click(await screen.findByRole('button', { name: 'Test WhatsApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Error validating access token');
  });

  test('a test message goes to the phone typed, and only when one is typed', async () => {
    const { test: check } = show();
    const send = await screen.findByRole('button', { name: 'Send test message' });
    expect(send).toBeDisabled();
    userEvent.type(screen.getByLabelText('Send a test message to'), '0712 345 678');
    userEvent.click(send);
    await waitFor(() => expect(check).toHaveBeenCalledWith('Shop A', '0712 345 678'));
  });

  test('"Who would be reminded?" explains each customer, in words', async () => {
    const preview = jest.fn().mockResolvedValue({
      send: [{ customer: 'C1', name: 'Amina', amount: 1500, days_overdue: 9, reminder_number: 1 }],
      skipped: [
        { customer: 'C2', name: 'Juma', reason: 'opted_out' },
        { customer: 'C3', name: 'Neema', reason: 'waiting' },
        { customer: 'C4', name: 'Otieno', reason: 'no_number' },
      ],
    });
    show({ preview });
    userEvent.click(await screen.findByRole('button', { name: 'Who would be reminded?' }));
    const list = await screen.findByRole('region', { name: 'Next run' });
    expect(within(list).getByText(/Amina would be reminded of KES 1,500, 9 days overdue \(reminder 1\)/)).toBeInTheDocument();
    expect(within(list).getByText('Juma would be left out: asked not to get messages.')).toBeInTheDocument();
    expect(within(list).getByText('Neema would be left out: reminded recently.')).toBeInTheDocument();
    expect(within(list).getByText('Otieno would be left out: no mobile number WhatsApp can use.')).toBeInTheDocument();
  });

  test('when nobody is due, it says so', async () => {
    show();
    userEvent.click(await screen.findByRole('button', { name: 'Who would be reminded?' }));
    expect(await screen.findByText('Nobody is due a reminder right now.')).toBeInTheDocument();
  });

  test('recent messages show what went out, what failed and why, and what customers wrote', async () => {
    const messages = jest.fn().mockResolvedValue([
      { name: 'M1', direction: 'Out', kind: 'Payment reminder', status: 'Delivered', party_name: 'Amina', phone: '254712345678' },
      { name: 'M2', direction: 'Out', kind: 'Receipt', status: 'Failed', party_name: '', phone: '254700000000', error: 'WhatsApp: number is not on WhatsApp' },
      { name: 'M3', direction: 'In', kind: 'Inbound', status: 'Received', party_name: 'Amina', phone: '254712345678', body: 'BALANCE' },
    ]);
    show({ messages });
    userEvent.click(await screen.findByRole('button', { name: 'Recent messages' }));
    expect(await screen.findByText('Reminder to Amina: delivered')).toBeInTheDocument();
    expect(screen.getByText('Receipt to 254700000000: failed. WhatsApp: number is not on WhatsApp')).toBeInTheDocument();
    expect(screen.getByText('From Amina: BALANCE')).toBeInTheDocument();
    userEvent.click(screen.getByRole('button', { name: 'Hide recent messages' }));
    expect(screen.queryByText('From Amina: BALANCE')).not.toBeInTheDocument();
  });

  test('a card that cannot load says so, and nothing was changed', async () => {
    show({ load: jest.fn().mockRejectedValue(new Error('down')) });
    expect(await screen.findByText('We could not load the WhatsApp settings')).toBeInTheDocument();
  });

  test('the message templates are tucked away until asked for', async () => {
    show();
    await screen.findByLabelText('Access token');
    expect(screen.queryByLabelText('Reminder template name')).not.toBeInTheDocument();
    userEvent.click(screen.getByRole('button', { name: 'Message templates' }));
    expect(screen.getByLabelText('Reminder template name')).toHaveValue('murzak_payment_reminder');
  });

  test('only the owner sees it, and nothing is read for anyone else', async () => {
    const { load } = show({}, 'cashier');
    await waitFor(() => expect(getMyAccess).toHaveBeenCalled());
    expect(screen.queryByText('WhatsApp')).not.toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();
  });
});
