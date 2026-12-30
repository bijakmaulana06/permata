import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/** Tiruan kecil API S3 multipart, cukup untuk menguji alur unggahan. */
export async function startFakeS3() {
  const uploads = new Map<string, Map<number, Buffer>>();
  const objects = new Map<string, Buffer>();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://s3.test");
    const key = decodeURIComponent(url.pathname);
    const id = url.searchParams.get("uploadId");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const xml = (status: number, text = "") =>
      res.writeHead(status, { "content-type": "application/xml" }).end(text && `<?xml version="1.0"?>${text}`);
    const etag = (data: Buffer) => `"${createHash("md5").update(data).digest("hex")}"`;

    if (req.method === "POST" && url.searchParams.has("uploads")) {
      const uploadId = randomUUID();
      uploads.set(uploadId, new Map());
      return xml(200, `<InitiateMultipartUploadResult><UploadId>${uploadId}</UploadId></InitiateMultipartUploadResult>`);
    }
    if (id) {
      const parts = uploads.get(id);
      if (!parts) return xml(404, "<Error><Code>NoSuchUpload</Code></Error>");
      if (req.method === "PUT") {
        parts.set(Number(url.searchParams.get("partNumber")), body);
        return res.writeHead(200, { etag: etag(body) }).end();
      }
      if (req.method === "GET") {
        const list = [...parts]
          .sort(([a], [b]) => a - b)
          .map(
            ([n, data]) =>
              `<Part><PartNumber>${n}</PartNumber><Size>${data.length}</Size><ETag>${etag(data)}</ETag></Part>`,
          );
        return xml(200, `<ListPartsResult>${list.join("")}</ListPartsResult>`);
      }
      if (req.method === "POST") {
        objects.set(key, Buffer.concat([...parts].sort(([a], [b]) => a - b).map(([, data]) => data)));
        uploads.delete(id);
        return xml(200, "<CompleteMultipartUploadResult><ETag>x</ETag></CompleteMultipartUploadResult>");
      }
      uploads.delete(id);
      return xml(204);
    }
    if (req.method === "GET" && url.searchParams.get("list-type") === "2") {
      return xml(200, `<ListBucketResult><KeyCount>${objects.size}</KeyCount></ListBucketResult>`);
    }
    const object = objects.get(key);
    if (req.method === "DELETE") {
      objects.delete(key);
      return xml(204);
    }
    if (!object) return xml(404);
    res.writeHead(200, { "content-length": object.length }).end(req.method === "HEAD" ? undefined : object);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    objects,
    uploads,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
