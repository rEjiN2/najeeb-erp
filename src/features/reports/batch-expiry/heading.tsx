import { BATCH_EXPIRY_DESCRIPTION, BATCH_EXPIRY_TITLE } from "./types";

export function BatchExpiryHeading() {
  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">
        {BATCH_EXPIRY_TITLE}
      </h1>
      <p className="text-muted-foreground text-sm">
        {BATCH_EXPIRY_DESCRIPTION}
      </p>
    </div>
  );
}
