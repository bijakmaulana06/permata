import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  ListPartsCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { AccessError } from "./access";
import type { Env } from "./env";
import { getSettings } from "./settings";

const PART_URL_TTL = 60 * 60;
const DOWNLOAD_URL_TTL = 5 * 60;

export interface StoredPart {
  partNumber: number;
  size: number;
  etag: string;
}

/** Cloudflare R2 lewat API S3. Isi berkas mengalir langsung dari browser. */
export function createStorage(env: Pick<Env, "R2_ENDPOINT" | "R2_ACCESS_KEY_ID" | "R2_SECRET_ACCESS_KEY" | "R2_BUCKET">) {
  const { R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET: Bucket } = env;
  if (!R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !Bucket) {
    throw new AccessError(409, "Penyimpanan berkas belum diatur. Hubungi Developer.");
  }
  const client = new S3Client({
    region: "auto",
    endpoint: R2_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    // Checksum bawaan SDK membuat URL bertanda tangan ditolak saat browser mengunggah.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  return {
    async start(Key: string, ContentType: string): Promise<string> {
      const result = await client.send(new CreateMultipartUploadCommand({ Bucket, Key, ContentType }));
      if (!result.UploadId) throw new Error("R2 tidak mengembalikan UploadId.");
      return result.UploadId;
    },

    /** Panjang bagian ikut ditandatangani, sehingga batas 200 MB tidak dapat dilampaui. */
    signPart(Key: string, UploadId: string, PartNumber: number, ContentLength: number): Promise<string> {
      return getSignedUrl(client, new UploadPartCommand({ Bucket, Key, UploadId, PartNumber, ContentLength }), {
        expiresIn: PART_URL_TTL,
        signableHeaders: new Set(["host", "content-length"]),
      });
    },

    async listParts(Key: string, UploadId: string): Promise<StoredPart[]> {
      const result = await client.send(new ListPartsCommand({ Bucket, Key, UploadId, MaxParts: 1000 }));
      return (result.Parts ?? []).map((part) => ({
        partNumber: part.PartNumber!,
        size: part.Size!,
        etag: part.ETag!,
      }));
    },

    async complete(Key: string, UploadId: string, parts: readonly StoredPart[]): Promise<void> {
      await client.send(
        new CompleteMultipartUploadCommand({
          Bucket,
          Key,
          UploadId,
          MultipartUpload: { Parts: parts.map(({ partNumber, etag }) => ({ PartNumber: partNumber, ETag: etag })) },
        }),
      );
    },

    /** Membaca paling banyak satu nama berkas, cukup untuk menguji alamat, kunci, dan bucket. */
    async check(): Promise<void> {
      await client.send(new ListObjectsV2Command({ Bucket, MaxKeys: 1 }), { abortSignal: AbortSignal.timeout(10_000) });
    },

    async size(Key: string): Promise<number | null> {
      try {
        return (await client.send(new HeadObjectCommand({ Bucket, Key }))).ContentLength ?? null;
      } catch (error) {
        if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
        throw error;
      }
    },

    async abort(Key: string, UploadId: string): Promise<void> {
      await client.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId }));
    },

    async remove(Key: string): Promise<void> {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
    },

    signDownload(Key: string, fileName: string): Promise<string> {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket,
          Key,
          // Selalu diunduh, tidak pernah dirender sebagai halaman.
          ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        }),
        { expiresIn: DOWNLOAD_URL_TTL },
      );
    },
  };
}

export type Storage = ReturnType<typeof createStorage>;
export const getStorage = async () => createStorage(await getSettings());
