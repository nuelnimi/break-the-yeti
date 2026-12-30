import "server-only";

const PUBLISHER = process.env.WALRUS_PUBLISHER || "https://publisher.walrus-testnet.walrus.space";

/** Stores bytes on Walrus testnet and returns the blob ID. */
export async function store(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const res = await fetch(`${PUBLISHER}/v1/blobs?epochs=10`, {
    method: "PUT",
    body: bytes,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Walrus answered ${res.status}`);
  const json = (await res.json()) as { newlyCreated?: { blobObject?: { blobId?: string } }; alreadyCertified?: { blobId?: string } };
  const id = json.newlyCreated?.blobObject?.blobId ?? json.alreadyCertified?.blobId;
  if (typeof id !== "string") throw new Error("Walrus did not return a blob ID");
  return id;
}
