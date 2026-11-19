import { appStore } from '../store/appStore';

export interface RealDebridResolvedLink {
  directUrl: string;
  filename: string;
  sizeBytes: number;
}

export class RealDebridResolver {
  private readonly baseUrl = 'https://api.real-debrid.com/rest/1.0';

  public async resolveMagnetOrLink(magnetOrUrl: string): Promise<RealDebridResolvedLink> {
    const { realDebridApiKey } = appStore.getSettings();
    if (!realDebridApiKey || !realDebridApiKey.trim()) {
      throw new Error(
        'Real-Debrid API key is not configured. Open Settings -> Pro Integrations to add your key.'
      );
    }

    const headers = {
      Authorization: `Bearer ${realDebridApiKey.trim()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    };

    // Case 1: Magnet URI -> addMagnet -> selectFiles -> info -> unrestrict/link
    if (magnetOrUrl.startsWith('magnet:?')) {
      const addRes = await fetch(`${this.baseUrl}/torrents/addMagnet`, {
        method: 'POST',
        headers,
        body: new URLSearchParams({ magnet: magnetOrUrl }).toString(),
      });

      if (!addRes.ok) {
        const errText = await addRes.text();
        throw new Error(`Real-Debrid addMagnet failed (${addRes.status}): ${errText}`);
      }

      const addData = (await addRes.json()) as { id: string; uri: string };
      const torrentId = addData.id;

      // Select all video files
      await fetch(`${this.baseUrl}/torrents/selectFiles/${torrentId}`, {
        method: 'POST',
        headers,
        body: new URLSearchParams({ files: 'all' }).toString(),
      });

      // Fetch torrent info to obtain generated host link
      const infoRes = await fetch(`${this.baseUrl}/torrents/info/${torrentId}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${realDebridApiKey.trim()}` },
      });

      if (!infoRes.ok) {
        throw new Error(`Real-Debrid torrents/info failed (${infoRes.status})`);
      }

      const infoData = (await infoRes.json()) as {
        filename: string;
        bytes: number;
        links?: string[];
      };

      const firstHostLink = infoData.links?.[0];
      if (!firstHostLink) {
        throw new Error(
          'Real-Debrid is caching this torrent on remote servers. Please retry once cached.'
        );
      }

      return this.unrestrictLink(firstHostLink, realDebridApiKey.trim());
    }

    // Case 2: Direct hoster link -> unrestrict/link
    return this.unrestrictLink(magnetOrUrl, realDebridApiKey.trim());
  }

  private async unrestrictLink(
    link: string,
    apiKey: string
  ): Promise<RealDebridResolvedLink> {
    const res = await fetch(`${this.baseUrl}/unrestrict/link`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ link }).toString(),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Real-Debrid unrestrict/link failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as {
      download: string;
      filename: string;
      filesize: number;
    };

    return {
      directUrl: data.download,
      filename: data.filename || 'debrid-video.mp4',
      sizeBytes: Number(data.filesize) || 0,
    };
  }
}

export const realDebridResolver = new RealDebridResolver();
