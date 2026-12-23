-- F03. Vitrine, compra e gateway de pagamento.

CREATE TABLE tickets (
  id            text PRIMARY KEY,
  event_id      text NOT NULL REFERENCES events (id),
  code          text NOT NULL,
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  checked_in    boolean NOT NULL DEFAULT false,
  checked_in_at timestamptz,
  price_cents   integer NOT NULL CHECK (price_cents > 0),
  channel       text NOT NULL CHECK (channel IN ('storefront', 'partner')),
  buyer_user_id text REFERENCES users (id),
  buyer_email   text NOT NULL,
  card_last4    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  decided_at    timestamptz
);

CREATE UNIQUE INDEX tickets_code_unique ON tickets (code);
CREATE INDEX tickets_event_status_idx ON tickets (event_id, status);
CREATE INDEX tickets_buyer_idx ON tickets (buyer_user_id, created_at);

-- Fila do gateway simulado: o que o "sistema externo" vai responder, e quando.
-- Um gateway real não teria esta tabela; ele chamaria o mesmo processador por webhook.
CREATE TABLE gateway_requests (
  ticket_id    text PRIMARY KEY REFERENCES tickets (id),
  approved     boolean NOT NULL,
  respond_at   timestamptz NOT NULL,
  delivered_at timestamptz
);

CREATE INDEX gateway_requests_due_idx ON gateway_requests (respond_at) WHERE delivered_at IS NULL;
