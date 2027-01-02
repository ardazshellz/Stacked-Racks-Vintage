type KeptPhoto = { headers: [string, string][]; body: string };

/** The upload route clears this tag when it removes the photo. */
export const photoTag = (path: string) => `photo:${path}`;

/** Keeps a finished photo so the next CDN miss skips the download and resize. Only a 200 is kept: failures are passed on and tried again next time. */
export async function keptPhoto(make: () => Promise<Response>, keep: (make: () => Promise<KeptPhoto>) => Promise<KeptPhoto>): Promise<Response> {
  let failed: Response | undefined;
  try {
    const photo = await keep(async () => {
      const response = await make();
      if (response.status !== 200) {
        failed = response;
        throw new Error("Photo not kept");
      }
      return { headers: [...response.headers], body: Buffer.from(await response.arrayBuffer()).toString("base64") };
    });
    return new Response(Buffer.from(photo.body, "base64"), { headers: photo.headers });
  } catch {
    return failed ?? make(); // No failed photo means the cache itself broke.
  }
}
