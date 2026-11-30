import { WHATSAPP_DEFAULTS, fromServer, problems, savedSecrets, statusOf, toSave, whoOf } from './whatsappModel';

describe('what the form starts with', () => {
  test('nothing saved gives the defaults, with everything off except answers', () => {
    const values = fromServer(null);
    expect(values).toEqual(WHATSAPP_DEFAULTS);
    expect([values.enabled, values.send_receipts, values.send_reminders, values.send_order_updates]).toEqual([0, 0, 0, 0]);
    expect(values.auto_reply).toBe(1);
  });

  test('what the server holds replaces the defaults, and what it does not hold stays', () => {
    const values = fromServer({ phone_number_id: '111', reminder_max: 5, send_hour: null, unknown: 'x' });
    expect(values.phone_number_id).toBe('111');
    expect(values.reminder_max).toBe(5);
    expect(values.send_hour).toBe(9);
    expect(values.unknown).toBeUndefined();
  });

  test('the default schedule is gentle: after a day, then weekly, at most three times, from nine', () => {
    expect([WHATSAPP_DEFAULTS.reminder_first_after_days, WHATSAPP_DEFAULTS.reminder_repeat_days, WHATSAPP_DEFAULTS.reminder_max, WHATSAPP_DEFAULTS.send_hour]).toEqual([1, 7, 3, 9]);
  });

  test('the template names match the ones the guide tells the owner to register', () => {
    expect([WHATSAPP_DEFAULTS.template_receipt, WHATSAPP_DEFAULTS.template_reminder, WHATSAPP_DEFAULTS.template_order_update]).toEqual(['murzak_receipt', 'murzak_payment_reminder', 'murzak_order_update']);
  });
});

describe('keys', () => {
  test('a key the server already holds is known as saved, and nothing else is', () => {
    expect(savedSecrets({ access_token: '***', app_secret: '' })).toEqual({ access_token: true, app_secret: false });
    expect(savedSecrets(null)).toEqual({ access_token: false, app_secret: false });
  });
});

describe('the status', () => {
  test('nothing saved, or a number without a key, is not set up', () => {
    expect(statusOf(null)).toBe('notSetUp');
    expect(statusOf({ phone_number_id: '111', access_token: '', enabled: 1 })).toBe('notSetUp');
    expect(statusOf({ phone_number_id: '', access_token: '***', enabled: 1 })).toBe('notSetUp');
  });

  test('set up but switched off, and switched on', () => {
    expect(statusOf({ phone_number_id: '111', access_token: '***', enabled: 0 })).toBe('off');
    expect(statusOf({ phone_number_id: '111', access_token: '***', enabled: 1 })).toBe('on');
  });
});

describe('what is wrong with the form', () => {
  const ready = { ...WHATSAPP_DEFAULTS, enabled: 1, phone_number_id: '111', access_token: '***', app_secret: '***' };

  test('a complete form has no problems', () => {
    expect(problems(ready)).toEqual({});
  });

  test('a form that is switched off may be saved half filled in, so setting up can take two visits', () => {
    expect(problems({ ...WHATSAPP_DEFAULTS, phone_number_id: '111' })).toEqual({});
  });

  test('switching on needs the number, the key and the secret', () => {
    expect(problems({ ...ready, phone_number_id: '', access_token: '', app_secret: '' })).toEqual({
      phone_number_id: 'phoneIdMissing',
      access_token: 'tokenMissing',
      app_secret: 'secretMissing',
    });
  });

  test('the ids are digits only, switched on or not', () => {
    expect(problems({ ...WHATSAPP_DEFAULTS, phone_number_id: '+254 712', business_account_id: 'abc' })).toEqual({ phone_number_id: 'numberWrong', business_account_id: 'numberWrong' });
  });

  test('the schedule is kept within what the server accepts', () => {
    expect(problems({ ...ready, send_hour: 24, reminder_max: 11, reminder_repeat_days: 0 })).toEqual({ send_hour: 'hourWrong', reminder_max: 'maxWrong', reminder_repeat_days: 'repeatWrong' });
    expect(problems({ ...ready, send_hour: 0, reminder_max: 10, reminder_repeat_days: 1 })).toEqual({});
    expect(problems({ ...ready, send_hour: '', reminder_max: 'x' })).toEqual({ send_hour: 'hourWrong', reminder_max: 'maxWrong' });
  });

  test('a template name uses lower case letters, digits and underscores only', () => {
    expect(problems({ ...ready, template_reminder: 'Payment Reminder' })).toEqual({ template_reminder: 'templateWrong' });
    expect(problems({ ...ready, template_reminder: 'reminder_2' })).toEqual({});
  });
});

describe('what is sent to the server', () => {
  test('switches and amounts are numbers, text is trimmed', () => {
    const sent = toSave({ ...WHATSAPP_DEFAULTS, enabled: '1', send_hour: '8', reminder_min_amount: '50', phone_number_id: ' 111 ', payment_instructions: '  Pay at the till  ' });
    expect(sent.enabled).toBe(1);
    expect(sent.send_hour).toBe(8);
    expect(sent.reminder_min_amount).toBe(50);
    expect(sent.phone_number_id).toBe('111');
    expect(sent.payment_instructions).toBe('Pay at the till');
  });

  test('a saved key stays "***" so the server keeps it, and a new one is sent as typed', () => {
    expect(toSave({ ...WHATSAPP_DEFAULTS, access_token: '***', app_secret: ' new-secret ' })).toMatchObject({ access_token: '***', app_secret: 'new-secret' });
  });

  test('only the settings the server knows are sent', () => {
    expect(Object.keys(toSave({ ...WHATSAPP_DEFAULTS, extra: 1 }))).toEqual(Object.keys(WHATSAPP_DEFAULTS));
  });
});

describe('the message list', () => {
  test('shows the name when the server knows it, otherwise the number', () => {
    expect(whoOf({ party_name: 'Amina', phone: '254712345678' })).toBe('Amina');
    expect(whoOf({ party_name: '', phone: '254712345678' })).toBe('254712345678');
    expect(whoOf({})).toBe('');
  });
});
