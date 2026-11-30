import React from 'react';
import LinkList from './LinkList';
import MpesaCard from './MpesaCard';
import PaymentMethodsCard from './PaymentMethodsCard';
import TillOptionsCard from './TillOptionsCard';
import WhatsAppCard from './WhatsAppCard';
import DeviceCard from './DeviceCard';
import { OLD, legacy } from './settingsModel';
import T from './strings.settings';

const L = T.till.links;

/**
 * Settings, Till and payments (tickets P3-1 and P5-3): the payment method switches, the till options, the choices kept on
 * this device, the M-Pesa keys and the WhatsApp connection (masked, owner only), and links to the current screens for what else holds keys or rules (Pesapal,
 * PayPal, bank accounts, discount rules, loyalty programmes).
 *
 *   payments   { load, save } for the payment method switches (tests)
 *   options    { load, save, afterSave } for the till options (tests)
 *   device     { read, write } for the device choices (tests)
 *   mpesa      { load, save, test, testWithPhone, turnOff, loadAccounts } for the M-Pesa card (tests)
 *   whatsapp   { load, save, test, preview, messages } for the WhatsApp card (tests)
 */
const TillSection = ({ payments = {}, options = {}, device = {}, mpesa = {}, whatsapp = {}, search = '' }) => {
  const highlight = new URLSearchParams(search).get('section') || '';
  const items = [
    { key: 'payment-gateways', title: L.gateways.title, text: L.gateways.text, to: legacy(OLD.paymentGateways) },
    { key: 'payment-methods', title: L.credit.title, text: L.credit.text, to: legacy(OLD.paymentMethods) },
    { key: 'bank-accounts', title: L.banks.title, text: L.banks.text, to: legacy(OLD.bankAccounts) },
    { key: 'inventory-discounts', title: L.discounts.title, text: L.discounts.text, to: legacy(OLD.inventoryDiscounts) },
    { key: 'loyalty-programs', title: L.loyalty.title, text: L.loyalty.text, to: legacy(OLD.loyalty) },
  ];
  return (
    <>
      <PaymentMethodsCard {...payments} />
      <MpesaCard {...mpesa} />
      <WhatsAppCard {...whatsapp} />
      <TillOptionsCard {...options} />
      <DeviceCard {...device} />
      <LinkList id="till-links" title={L.title} subtitle={L.subtitle} items={items} highlightKey={highlight} />
    </>
  );
};

export default TillSection;
