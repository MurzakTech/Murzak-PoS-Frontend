import React, { useCallback, useEffect, useState } from 'react';
import Button from '../components/Button';
import Card from '../components/Card';
import { Chip } from '../components/Chip';
import EmptyState from '../components/EmptyState';
import Field from '../components/Field';
import { SkeletonText } from '../components/Skeleton';
import Switch from '../components/Switch';
import { formatMoney } from '../components/format';
import { useAccess } from '../access/AccessProvider';
import { getWhatsAppSettings, listWhatsAppMessages, previewReminders, saveWhatsAppSettings, testWhatsApp } from '../../api/whatsappApi';
import fill from '../labels/fill';
import { WHATSAPP_DEFAULTS, fromServer, problems, savedSecrets, statusOf, toSave, whoOf } from './whatsappModel';
import SecretField from './SecretField';
import useSettingsUser from './useSettingsUser';
import T from './strings.settings';

const W = T.whatsapp;

/**
 * Settings, Till and payments, WhatsApp: the connection to the business's WhatsApp Business number, what the till sends by itself
 * (receipts, reminders for unpaid balances, order updates, answers to BALANCE and STOP), the reminder schedule, and the two values
 * Meta needs to call the till back. Keys are password boxes and a saved key is never shown again. "Who would be reminded?" lists
 * who the next run would message, and who it would leave out and why, without sending anything. Only the owner can change it.
 *
 *   load, save, test, preview, messages   injectable for tests; they default to the server calls
 */
const WhatsAppCard = ({ load = getWhatsAppSettings, save = saveWhatsAppSettings, test = testWhatsApp, preview = previewReminders, messages = listWhatsAppMessages }) => {
  const access = useAccess();
  const { company } = useSettingsUser();
  const owner = access.tier === 'owner';
  const [state, setState] = useState({ status: 'loading', saved: null });
  const [values, setValues] = useState(WHATSAPP_DEFAULTS);
  const [wasSaved, setWasSaved] = useState(savedSecrets(null));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null); // { tone: 'success' | 'error', text }
  const [advanced, setAdvanced] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [plan, setPlan] = useState(null); // { send, skipped } from "Who would be reminded?"
  const [recent, setRecent] = useState(null); // the recent messages, once asked for

  const reload = useCallback(() => {
    if (!company) return Promise.resolve();
    return load(company)
      .then((saved) => {
        setState({ status: 'ready', saved });
        setValues(fromServer(saved));
        setWasSaved(savedSecrets(saved));
      })
      .catch(() => setState({ status: 'error', saved: null }));
  }, [company, load]);

  useEffect(() => {
    if (!owner) return;
    setState({ status: 'loading', saved: null });
    reload();
  }, [owner, company, reload]);

  if (!owner) return null;

  const saved = state.saved;
  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const flag = (field) => Boolean(Number(values[field]));
  const toggle = (field) => (on) => set(field)(on ? 1 : 0);
  const whole = (field) => (value) => set(field)(value.replace(/\D/g, ''));

  const doSave = async () => {
    const found = problems(values);
    const shown = {};
    Object.keys(found).forEach((key) => {
      shown[key] = W.problems[found[key]];
    });
    setErrors(shown);
    if (Object.keys(found).length) {
      setResult({ tone: 'error', text: W.fillIn });
      return;
    }
    setBusy('save');
    setResult(null);
    try {
      await save(company, toSave(values));
      setResult({ tone: 'success', text: W.savedLine });
      await reload();
    } catch (error) {
      setResult({ tone: 'error', text: error.message });
    }
    setBusy('');
  };

  const doTest = async (withPhone) => {
    setBusy('test');
    setResult(null);
    try {
      const reply = await test(company, withPhone ? testPhone : undefined);
      setResult({ tone: 'success', text: reply.message });
    } catch (error) {
      setResult({ tone: 'error', text: error.message });
    }
    setBusy('');
  };

  const doPreview = async () => {
    setBusy('preview');
    setResult(null);
    try {
      setPlan(await preview(company));
    } catch (error) {
      setResult({ tone: 'error', text: error.message });
    }
    setBusy('');
  };

  const toggleMessages = async () => {
    if (recent) {
      setRecent(null);
      return;
    }
    setBusy('messages');
    try {
      setRecent(await messages(company));
    } catch (error) {
      setResult({ tone: 'error', text: error.message });
    }
    setBusy('');
  };

  const status = statusOf(saved);
  const chip = <Chip icon={status === 'on' ? 'check' : 'info'} tone={status === 'on' ? 'brand' : 'neutral'}>{W.status[status]}</Chip>;

  const planLines = plan
    ? [
        ...plan.send.map((p) => fill(W.previewSend, { name: p.name, amount: formatMoney(p.amount), days: p.days_overdue, number: p.reminder_number })),
        ...plan.skipped.map((p) => fill(W.previewSkip, { name: p.name, reason: W.reasons[p.reason] || p.reason })),
      ]
    : [];

  const messageLine = (m) => {
    if (m.direction === 'In') return fill(W.messageReceived, { who: whoOf(m), text: m.body });
    const line = fill(W.messageSent, { kind: W.kinds[m.kind] || m.kind, who: whoOf(m), status: W.statuses[m.status] || m.status });
    return m.status === 'Failed' && m.error ? fill(W.messageFailed, { line, error: m.error }) : line;
  };

  let body;
  if (state.status === 'loading') body = <div aria-busy="true" aria-label={W.loading}><SkeletonText lines={5} /></div>;
  else if (state.status === 'error') body = <EmptyState icon="alert" tone="error" title={W.errorTitle} description={W.errorText} action={{ label: T.shell.retry, onClick: reload }} level={3} />;
  else {
    body = (
      <div className="nl-settings-list nl-whatsapp">
        <ul className="nl-settings-switches">
          <li className="nl-settings-switch">
            <Switch label={W.on} checked={flag('enabled')} onChange={toggle('enabled')} />
          </li>
        </ul>

        <div className="nl-settings-fields">
          <Field id="whatsapp-phone-id" label={W.phoneId} helper={W.phoneIdHelp} value={String(values.phone_number_id)} onChange={set('phone_number_id')} error={errors.phone_number_id} inputMode="numeric" autoComplete="off" />
          <Field id="whatsapp-account-id" label={W.accountId} value={String(values.business_account_id)} onChange={set('business_account_id')} error={errors.business_account_id} inputMode="numeric" autoComplete="off" />
          <SecretField id="whatsapp-token" label={W.token} helper={W.tokenHelp} value={values.access_token} wasSaved={wasSaved.access_token} onChange={set('access_token')} error={errors.access_token} />
          <SecretField id="whatsapp-secret" label={W.secret} helper={W.secretHelp} value={values.app_secret} wasSaved={wasSaved.app_secret} onChange={set('app_secret')} error={errors.app_secret} />
        </div>

        <h3 className="nl-label">{W.whatTitle}</h3>
        <ul className="nl-settings-switches">
          <li className="nl-settings-switch">
            <Switch label={W.receipts} checked={flag('send_receipts')} onChange={toggle('send_receipts')} />
          </li>
          <li className="nl-settings-switch">
            <Switch label={W.reminders} checked={flag('send_reminders')} onChange={toggle('send_reminders')} />
          </li>
          <li className="nl-settings-switch">
            <Switch label={W.orders} checked={flag('send_order_updates')} onChange={toggle('send_order_updates')} />
          </li>
          <li className="nl-settings-switch">
            <Switch label={W.answers} checked={flag('auto_reply')} onChange={toggle('auto_reply')} />
          </li>
        </ul>

        {flag('send_reminders') ? (
          <>
            <h3 className="nl-label">{W.scheduleTitle}</h3>
            <div className="nl-settings-fields">
              <Field id="whatsapp-first" label={W.firstAfter} value={String(values.reminder_first_after_days)} onChange={whole('reminder_first_after_days')} inputMode="numeric" autoComplete="off" />
              <Field id="whatsapp-repeat" label={W.repeatEvery} value={String(values.reminder_repeat_days)} onChange={whole('reminder_repeat_days')} error={errors.reminder_repeat_days} inputMode="numeric" autoComplete="off" />
              <Field id="whatsapp-max" label={W.atMost} value={String(values.reminder_max)} onChange={whole('reminder_max')} error={errors.reminder_max} inputMode="numeric" autoComplete="off" />
              <Field id="whatsapp-minimum" label={W.minimum} value={String(values.reminder_min_amount)} onChange={whole('reminder_min_amount')} inputMode="numeric" autoComplete="off" />
              <Field id="whatsapp-hour" label={W.hour} helper={W.hourHelp} value={String(values.send_hour)} onChange={whole('send_hour')} error={errors.send_hour} inputMode="numeric" autoComplete="off" />
              <Field id="whatsapp-pay" label={W.howToPay} helper={W.howToPayHelp} value={values.payment_instructions} onChange={set('payment_instructions')} autoComplete="off" />
            </div>
          </>
        ) : null}

        {saved ? (
          <>
            <h3 className="nl-label">{W.connectTitle}</h3>
            <p className="nl-settings-hint">{W.connectText}</p>
            <div className="nl-settings-fields">
              <Field id="whatsapp-webhook" label={W.webhook} value={saved.webhook_url || ''} readOnly />
              <Field id="whatsapp-verify" label={W.verifyToken} value={saved.verify_token || ''} readOnly />
            </div>
          </>
        ) : null}

        <div>
          <Button variant="ghost" size="small" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
            {advanced ? W.advancedHide : W.advanced}
          </Button>
          {advanced ? (
            <div className="nl-settings-fields">
              <p className="nl-settings-hint">{W.advancedText}</p>
              <Field id="whatsapp-language" label={W.language} value={values.template_language} onChange={set('template_language')} autoComplete="off" />
              <Field id="whatsapp-t-receipt" label={W.templateReceipt} value={values.template_receipt} onChange={set('template_receipt')} error={errors.template_receipt} autoComplete="off" />
              <Field id="whatsapp-t-reminder" label={W.templateReminder} value={values.template_reminder} onChange={set('template_reminder')} error={errors.template_reminder} autoComplete="off" />
              <Field id="whatsapp-t-order" label={W.templateOrder} value={values.template_order_update} onChange={set('template_order_update')} error={errors.template_order_update} autoComplete="off" />
            </div>
          ) : null}
        </div>

        {result ? (
          <p className={result.tone === 'error' ? 'nl-error' : 'nl-settings-note'} role={result.tone === 'error' ? 'alert' : 'status'}>
            {result.text}
          </p>
        ) : null}

        <div className="nl-settings-actions">
          <Button variant="primary" loading={busy === 'save'} disabled={Boolean(busy)} onClick={doSave}>
            {busy === 'save' ? W.saving : W.save}
          </Button>
          {saved ? (
            <Button variant="secondary" loading={busy === 'test'} disabled={Boolean(busy)} onClick={() => doTest(false)}>
              {busy === 'test' ? W.testing : W.test}
            </Button>
          ) : null}
          {saved ? (
            <Button variant="secondary" loading={busy === 'preview'} disabled={Boolean(busy)} onClick={doPreview}>
              {busy === 'preview' ? W.previewing : W.preview}
            </Button>
          ) : null}
          {saved ? (
            <Button variant="ghost" disabled={busy === 'messages'} aria-expanded={Boolean(recent)} onClick={toggleMessages}>
              {recent ? W.messagesHide : W.messages}
            </Button>
          ) : null}
        </div>

        {saved ? (
          <div className="nl-settings-actions">
            <Field id="whatsapp-test-phone" label={W.testPhone} placeholder={W.testPhonePlaceholder} value={testPhone} onChange={setTestPhone} inputMode="tel" autoComplete="off" />
            <Button variant="secondary" disabled={!testPhone.trim() || Boolean(busy)} onClick={() => doTest(true)}>
              {W.testSend}
            </Button>
          </div>
        ) : null}

        {plan ? (
          <section aria-label={W.previewTitle}>
            <h3 className="nl-label">{W.previewTitle}</h3>
            {planLines.length ? (
              <ul>
                {planLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p className="nl-settings-note">{W.previewNone}</p>
            )}
          </section>
        ) : null}

        {recent ? (
          <section aria-label={W.messages}>
            <h3 className="nl-label">{W.messages}</h3>
            {recent.length ? (
              <ul>
                {recent.map((m) => (
                  <li key={m.name}>{messageLine(m)}</li>
                ))}
              </ul>
            ) : (
              <p className="nl-settings-note">{W.messagesNone}</p>
            )}
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div className="nl-settings-card" data-card="whatsapp">
      <Card title={W.title} subtitle={W.subtitle} actions={chip}>
        {body}
      </Card>
    </div>
  );
};

export default WhatsAppCard;
