import { WxPay, PaySignUtil, Order } from 'yungouos-pay-node-sdk';

const MCH_ID = process.env.YUNGOUOS_MCH_ID || '';
const PAY_KEY = process.env.YUNGOUOS_PAY_KEY || '';
const NOTIFY_URL = process.env.YUNGOUOS_NOTIFY_URL || '';

function ensureConfig() {
  if (!MCH_ID || !PAY_KEY) {
    throw new Error('YunGouOS 支付未配置，请在 .env 中设置 YUNGOUOS_MCH_ID 和 YUNGOUOS_PAY_KEY');
  }
}

export interface CreateOrderParams {
  outTradeNo: string;
  totalFee: string;
  body: string;
  attach?: string;
}

export async function createNativeOrder(params: CreateOrderParams): Promise<string> {
  ensureConfig();
  const qrUrl = await WxPay.nativePayAsync(
    params.outTradeNo,
    params.totalFee,
    MCH_ID,
    params.body,
    '2',          // type: 2=二维码链接
    null,         // app_id
    params.attach || null,
    NOTIFY_URL,
    null,         // auto
    null,         // auto_node
    null,         // config_no
    null,         // biz_params
    PAY_KEY,
  );
  return qrUrl;
}

export async function createCashierOrder(params: CreateOrderParams & { returnUrl?: string }): Promise<string> {
  ensureConfig();
  const cashierUrl = await WxPay.cashierPayAsync(
    params.outTradeNo,
    params.totalFee,
    MCH_ID,
    params.body,
    null,         // app_id
    params.attach || null,
    NOTIFY_URL,
    params.returnUrl || null,
    null,         // auto
    null,         // auto_node
    null,         // config_no
    null,         // biz_params
    PAY_KEY,
  );
  return cashierUrl;
}

export function verifyNotifySign(params: {
  code: string;
  orderNo: string;
  outTradeNo: string;
  payNo: string;
  money: string;
  mchId: string;
}, sign: string): boolean {
  return PaySignUtil.checkNotifySign(params, sign, PAY_KEY);
}

export async function queryOrder(outTradeNo: string) {
  ensureConfig();
  return Order.getOrderInfoAsync(outTradeNo, MCH_ID, PAY_KEY);
}
