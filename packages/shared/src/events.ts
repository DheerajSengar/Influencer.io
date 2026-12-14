export type DomainTopic =
  | "social.linked"
  | "social.reconnect_needed"
  | "click.logged"
  | "commission.confirmed"
  | "payout.completed"
  | "payout.failed"
  | "ticket.updated";

export interface DomainEvent<T = Record<string, unknown>> {
  topic: DomainTopic;
  occurredAt: string;
  payload: T;
}

/**
 * Publishes a domain event asynchronously to configured subscriber webhooks
 * (e.g. engagement-service notification listener) without blocking the caller.
 */
export async function publishDomainEvent<T extends Record<string, unknown>>(
  topic: DomainTopic,
  payload: T,
  subscriberUrls: string[] = []
): Promise<void> {
  const event: DomainEvent<T> = {
    topic,
    occurredAt: new Date().toISOString(),
    payload,
  };

  const targets =
    subscriberUrls.length > 0
      ? subscriberUrls
      : process.env.ENGAGEMENT_SERVICE_URL
        ? [`${process.env.ENGAGEMENT_SERVICE_URL}/internal/events`]
        : [];

  await Promise.allSettled(
    targets.map((url) =>
      fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-service-secret": process.env.INTERNAL_SERVICE_SECRET ?? "dev-internal-secret",
        },
        body: JSON.stringify(event),
      })
    )
  );
}
