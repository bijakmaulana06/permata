import { readFileSync } from "node:fs";
import { createServer as createHttp } from "node:http";
import net from "node:net";
import tls from "node:tls";

/**
 * Hanya untuk Workers lokal. Workers tidak menerima sertifikat buatan Supabase, dan di
 * Cloudflare celah itu ditutup Hyperdrive. Di sini Node yang membuka TLS-nya: satu port
 * lokal untuk setiap server Supabase, dengan sertifikat yang tetap diperiksa.
 */
const CA = readFileSync(new URL("./supabase-ca.crt", import.meta.url));
const ALLOWED = /^[a-z0-9.-]+\.supabase\.(com|co)$/;
const SSL_REQUEST = Buffer.from([0, 0, 0, 8, 4, 210, 22, 47]);

function open(host, port) {
  const server = net.createServer((client) => {
    const remote = net.connect(port, host, () => remote.write(SSL_REQUEST));
    const close = () => {
      client.destroy();
      remote.destroy();
    };
    client.on("error", close);
    client.on("close", close);
    remote.on("error", close);
    remote.once("data", (answer) => {
      if (answer.toString() !== "S") return close();
      const secure = tls.connect({ socket: remote, servername: host, ca: CA });
      secure.on("error", (error) => {
        console.error(`Jembatan Supabase: ${error.message}`);
        close();
      });
      secure.on("close", close);
      secure.once("secureConnect", () => {
        client.pipe(secure);
        secure.pipe(client);
      });
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

export function startBridge() {
  const ports = new Map();
  const http = createHttp(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const host = url.searchParams.get("host") ?? "";
    const port = Number(url.searchParams.get("port"));
    if (!ALLOWED.test(host) || ![5432, 6543].includes(port)) return response.writeHead(403).end();
    const key = `${host}:${port}`;
    if (!ports.has(key)) ports.set(key, open(host, port));
    response.end(String(await ports.get(key)));
  });
  return new Promise((resolve) => http.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${http.address().port}`)));
}
