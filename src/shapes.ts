/**
 * The Chesly API's answers (/v1), as the commands read them. JSON mode prints each answer as it
 * came, so these only describe the fields the terminal output and the chat lookup use.
 */
import { CliError } from './errors.js';

/**
 * `answer` when `valid` says it is what the request returns, else invalid_response (exit 1), in both
 * modes: an empty or foreign 2xx (a proxy, a captive portal) never passes for a result. `what` names
 * the expected answer: "The API's answer is not <what>."
 */
export function expectAnswer<T>(answer: unknown, valid: (value: unknown) => value is T, what: string): T {
  if (!valid(answer)) throw new CliError('invalid_response', `The API's answer is not ${what}.`);
  return answer;
}

/** `GET /v1/me`. JSON mode prints all of it; a terminal shows the fields below in words. */
export interface Me {
  key: { id: string; name: string; scope: string; api_version: string };
  /** The plan's limits (R117, R124), its event streams and history, and each account's send cap. */
  limits?: Record<string, unknown> & {
    requests_per_second?: number;
    requests_per_minute?: number;
    api_keys?: number;
    webhooks?: number;
    event_streams?: number;
    /** How many days of events the plan keeps (R124: 7, or 30 on Pro). */
    event_retention_days?: number;
    sends?: unknown;
  };
  /** This month's calls: `{ period_start, calls }`. */
  usage?: Record<string, unknown>;
  plan?: PlanSummary;
}

/**
 * The API plan and this period's usage, from `GET /v1/me` (v2, R117): a flat plan, monthly or yearly (2026-11-29), Read,
 * Starter, Personal or Pro. Calls are counted, never billed; transcription has the plan's minutes.
 */
export interface PlanSummary {
  /** The plan bought; a comp reads 'pro'; null without one. */
  plan: 'read' | 'starter' | 'personal' | 'pro' | null;
  /** unpaid: Stripe stopped retrying the payment, and there is no access. */
  status: 'none' | 'trialing' | 'active' | 'past_due' | 'unpaid' | 'canceled' | 'comped';
  trial_ends_at: string | null;
  /** The window usage counts in: the billing period on a monthly plan, the month that holds now on a yearly one. */
  period_start: string | null;
  period_end: string | null;
  /** How often the plan bills (2026-11-29); absent from an older API. */
  interval?: 'monthly' | 'yearly' | null;
  /** When the plan renews: the billing period's end (2026-11-29); absent from an older API. */
  renews_at?: string | null;
  /** When a canceled plan ends (the end of the period paid for); null while it renews. */
  cancel_at: string | null;
  /** Counted, never billed. */
  calls_this_period: number;
  transcription_seconds_this_period: number;
  /** The period's minutes in seconds: 0 Starter, 36,000 Personal, 180,000 Pro, 0 without a plan. */
  transcription_seconds_included: number;
  /**
   * A change waiting for the period's end (R118, R119): a downgrade, or yearly to monthly (2026-11-29), with how often
   * the plan bills after it (absent from an older API); null without one.
   */
  scheduled_change: { plan: 'read' | 'starter' | 'personal' | 'pro'; interval?: 'monthly' | 'yearly'; at: string } | null;
  /**
   * The free plan's month (2026-12-19): an account without a paid plan gets 100 requests and 10 replies a calendar
   * month, in UTC, back on the 1st (`resets_at`). Null while a plan is held; absent from an older API.
   */
  free?: FreeMonth | null;
}

/** `GET /v1/me`'s `plan.free`: this month's requests and replies on the free plan, and when they come back. */
export interface FreeMonth {
  requests_included: number;
  requests_this_month: number;
  replies_included: number;
  replies_this_month: number;
  resets_at: string;
}

/** One connected account's send cap (`limits.sends` in `GET /v1/me`), over rolling windows. */
export interface SendLimit {
  account_id: string | null;
  network: string;
  per_hour: number;
  per_day: number;
  used_last_hour: number;
  used_last_day: number;
}

export function isSendLimit(value: unknown): value is SendLimit {
  return (
    isRecord(value) &&
    typeof value.network === 'string' &&
    ['per_hour', 'per_day', 'used_last_hour', 'used_last_day'].every((field) => typeof value[field] === 'number')
  );
}

/** An API key, as `GET /v1/keys` lists it: never the key, only its first 12 and last 4 characters. */
export interface Key {
  id: string;
  name: string;
  scope: 'full' | 'read';
  prefix: string;
  last4: string;
  created_via: string;
  created_at: string;
  last_used_at: string | null;
}

export function isKeyList(value: unknown): value is { keys: Key[] } {
  return isRecord(value) && Array.isArray(value.keys) && value.keys.every((key) => isRecord(key) && typeof key.id === 'string');
}

/** Whether `value` is a `/v1/me` answer with the key's details. An empty 2xx body, or `{}`, is not. */
export function isMe(value: unknown): value is Me {
  if (typeof value !== 'object' || value === null) return false;
  const { key } = value as { key?: unknown };
  if (typeof key !== 'object' || key === null) return false;
  const { name, scope } = key as { name?: unknown; scope?: unknown };
  return typeof name === 'string' && typeof scope === 'string';
}

/** A connected chat account, as `/v1/accounts` returns it. */
export interface Account {
  id: string;
  network: string;
  display_name: string;
  /** Missing or null from an API that doesn't send it: shown as "unknown". */
  status?: 'connected' | 'disconnected' | 'needs_attention' | null;
  connected_at: string | null;
}

export function isAccountList(value: unknown): value is { accounts: Account[] } {
  return isRecord(value) && Array.isArray(value.accounts) && value.accounts.every(hasId);
}

/** A chat, as `/v1/chats` returns it. */
export interface Chat {
  id: string;
  account_id: string;
  network: string;
  name: string;
  type: 'dm' | 'group';
  unread_count: number;
  last_message_at: string | null;
  is_archived: boolean;
  is_pinned: boolean;
  is_muted: boolean;
  is_message_request: boolean;
  member_count: number;
}

/** `GET /v1/chats`: newest first, and `next_cursor` while there are more. */
export interface ChatPage {
  chats: Chat[];
  next_cursor: string | null;
}

export function isChatPage(value: unknown): value is ChatPage {
  return isRecord(value) && Array.isArray(value.chats) && value.chats.every(hasId);
}

/** A message, as the `/v1` message endpoints return it. `text` is capped at 4,000 characters (`truncated`). */
export interface Message {
  id: string;
  chat_id: string;
  sender: { name: string; is_me: boolean };
  text: string | null;
  truncated: boolean;
  type: 'text' | 'image' | 'video' | 'audio' | 'file' | 'other';
  /** The file the message carries; `id` is the media ID `chesly download` takes. Null for an email. */
  media: { id: string; mime_type?: string; file_name?: string } | null;
  sent_at: string;
  edited: boolean;
  deleted: boolean;
  reply_to: string | null;
  /** How far a message sent through the API got, for 30 days; null for every other message. */
  delivery?: Delivery | null;
  /** An email's headers and attachments, on network `email` only. */
  email?: EmailFields | null;
}

/** An email's headers and its attachments. An API from before attachments sends no `attachments`. */
export interface EmailFields {
  subject: string | null;
  from: EmailAddress;
  to: EmailAddress[];
  cc: EmailAddress[];
  attachments?: EmailAttachment[];
}

export interface EmailAddress {
  name: string | null;
  address: string;
}

/**
 * A file attached to an email, as a person sees it attached (inline pictures of the body are not).
 * Its `id` is a media ID, which `chesly download` takes as it takes a message's `media.id`.
 */
export interface EmailAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  size: number;
}

/** An attachment the CLI can name: one with a media ID. Its other fields are checked where they are shown. */
export function isEmailAttachment(value: unknown): value is EmailAttachment {
  return isRecord(value) && typeof value.id === 'string' && value.id !== '';
}

export interface Delivery {
  status: 'queued' | 'sent' | 'delivered' | 'failed';
  /** Why it failed: a fixed sentence per `code`, never the network's own words. */
  error: { code: string; message: string; certain: boolean } | null;
  updated_at: string;
}

/**
 * Where a delivery stands: its status, except that a failure is `unconfirmed` unless the API says it
 * is certain (R96: a timeout or an unexplained bridge error may still have delivered the message, and
 * reading it as failed invites a duplicate resend). Undefined for a message without a delivery.
 */
export function deliveryState(
  delivery: Delivery | null | undefined,
): 'queued' | 'sent' | 'delivered' | 'failed' | 'unconfirmed' | undefined {
  if (delivery === null || delivery === undefined) return undefined;
  if (delivery.status === 'failed') return delivery.error?.certain === true ? 'failed' : 'unconfirmed';
  return delivery.status;
}

/** Whether `value` is a message: the answer to a send, or to `GET /v1/messages/{id}`. */
export function isMessage(value: unknown): value is Message {
  return isRecord(value) && typeof value.id === 'string' && value.id !== '' && typeof value.chat_id === 'string';
}

/**
 * `GET /v1/chats/:chat_id/messages` (newest first, and `next_cursor` while there are older ones), or
 * search's answer: `{ messages: [...] }`.
 */
export function isMessageList(value: unknown): value is { messages: Message[]; next_cursor?: string | null } {
  return isRecord(value) && Array.isArray(value.messages) && value.messages.every(isMessage);
}

/** `GET /v1/messages/search` answers messages with the name and network of the chat each is in. */
export interface SearchHit extends Message {
  chat_name: string | null;
  network: string;
}

/** `GET /v1/catch_up`. `truncated` is set when messages were left out to keep the answer small. */
export interface CatchUp {
  chats: Array<{ chat: Chat; messages: Message[] }>;
  truncated: boolean;
}

export function isCatchUp(value: unknown): value is CatchUp {
  return (
    isRecord(value) &&
    Array.isArray(value.chats) &&
    value.chats.every((entry) => isRecord(entry) && hasId(entry.chat) && Array.isArray(entry.messages))
  );
}

/**
 * An event, as `/v1/events` and its stream send it. `data` depends on `type` (the event catalog):
 * `{ message, chat }` for message.received, message.sent and message.edited, `{ chat }`, `{ account }`,
 * or IDs such as `chat_id` and `message_id`.
 */
export interface ApiEvent {
  id: string;
  type: string;
  timestamp: string;
  data: Record<string, unknown>;
}

export function isApiEvent(value: unknown): value is ApiEvent {
  return isRecord(value) && typeof value.id === 'string' && typeof value.type === 'string' && isRecord(value.data);
}

/** A webhook: where Chesly posts the user's events, signed (Standard Webhooks). */
export interface Webhook {
  id: string;
  url: string;
  description: string | null;
  /** Empty: every type. */
  event_types: string[];
  /** Empty: every network but email. */
  networks: string[];
  payload: 'full' | 'ids';
  status: 'enabled' | 'disabled';
  /**
   * Why it is off: the user turned it off, it failed for 3 days, it answered 410, or the API key that
   * made or last changed it was revoked because it leaked (`key_revoked`).
   */
  disabled_reason: 'user' | 'failing' | 'gone' | 'key_revoked' | null;
  failing_since: string | null;
  created_at: string;
  updated_at: string;
}

function isWebhook(value: unknown): value is Webhook {
  return isRecord(value) && typeof value.id === 'string' && typeof value.url === 'string';
}

/** `POST /v1/webhooks`: the webhook and its signing secret, which no later answer shows. */
export function isCreatedWebhook(value: unknown): value is Webhook & { secret: string } {
  return isWebhook(value) && typeof (value as { secret?: unknown }).secret === 'string';
}

export function isWebhookList(value: unknown): value is { webhooks: Webhook[] } {
  return isRecord(value) && Array.isArray(value.webhooks) && value.webhooks.every(isWebhook);
}

/** `POST /v1/webhooks/{id}/rotate_secret`. The old secret keeps signing until the expiry. */
export interface RotatedSecret {
  secret: string;
  previous_secret_expires_at: string | null;
}

export function isRotatedSecret(value: unknown): value is RotatedSecret {
  return isRecord(value) && typeof value.secret === 'string';
}

export function isTestDelivery(value: unknown): value is { delivery_id: string } {
  return isRecord(value) && typeof value.delivery_id === 'string';
}

/** One attempt history: an event (or a test) posted to a webhook. */
export interface WebhookDelivery {
  id: string;
  event_id: string | null;
  event_type: string;
  status: 'pending' | 'succeeded' | 'failed' | 'discarded';
  attempts: number;
  next_attempt_at: string | null;
  last_attempt_at: string | null;
  last_status_code: number | null;
  last_error: string | null;
  last_response_excerpt: string | null;
  created_at: string;
  delivered_at: string | null;
}

export function isDeliveryPage(value: unknown): value is { deliveries: WebhookDelivery[]; next_cursor: string | null } {
  return isRecord(value) && Array.isArray(value.deliveries) && value.deliveries.every((d) => isRecord(d) && typeof d.id === 'string');
}

/** `POST /v1/media`: the uploaded file, whose `id` a send takes as `media_id`. */
export interface MediaUpload {
  id: string;
  mime_type: string;
  size: number;
  file_name: string;
}

export function isMediaUpload(value: unknown): value is MediaUpload {
  return isRecord(value) && typeof value.id === 'string' && value.id !== '';
}

function hasId(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
