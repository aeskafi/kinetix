package com.kinetix.mediamanager;

import android.app.DownloadManager;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.MimeTypeMap;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.libtorrent4j.AddTorrentParams;
import org.libtorrent4j.ErrorCode;
import org.libtorrent4j.SessionHandle;
import org.libtorrent4j.SessionManager;
import org.libtorrent4j.SessionParams;
import org.libtorrent4j.SettingsPack;
import org.libtorrent4j.Sha1Hash;
import org.libtorrent4j.StorageMode;
import org.libtorrent4j.TorrentFlags;
import org.libtorrent4j.TorrentHandle;
import org.libtorrent4j.TorrentStatus;
import org.libtorrent4j.swig.error_code;
import org.libtorrent4j.swig.session_params;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "KinetixMedia")
public class KinetixMediaPlugin extends Plugin {
    private static final String USER_AGENT =
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

    private ServerSocket serverSocket;
    private int proxyPort = 0;
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final ExecutorService proxyExecutor = Executors.newFixedThreadPool(16);

    // Embedded standalone BitTorrent engine (libtorrent4j)
    private final Object sessionLock = new Object();
    private SessionManager torrentSession;
    private SessionHandle torrentSessionHandle;
    private final Map<String, Sha1Hash> gidToInfoHash = new ConcurrentHashMap<>();
    private final Map<String, String> gidToSaveDir = new ConcurrentHashMap<>();
    private final Map<String, Boolean> gidExported = new ConcurrentHashMap<>();

    private SessionManager ensureTorrentSession() {
        synchronized (sessionLock) {
            if (torrentSession == null || !torrentSession.isRunning()) {
                // Use POSIX disk I/O instead of mmap_disk_io to prevent SIGBUS/SIGSEGV
                // crashes on Android 11-15 Scoped Storage / FUSE filesystems when
                // writing the first bytes after metadata resolution.
                session_params sp = new session_params();
                sp.set_posix_disk_io_constructor();
                SessionParams sessionParams = new SessionParams(sp);

                SettingsPack settings = SettingsPack.defaultSettings();
                settings.activeDownloads(3);
                settings.activeSeeds(1);
                settings.connectionsLimit(100);
                settings.maxQueuedDiskBytes(4 * 1024 * 1024);
                settings.setEnableDht(true);
                settings.setEnableLsd(false);
                sessionParams.setSettings(settings);

                torrentSession = new SessionManager();
                torrentSession.start(sessionParams);
                torrentSessionHandle = new SessionHandle(torrentSession.swig());
            }
            return torrentSession;
        }
    }

    private File getTorrentDownloadDir() {
        File base = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (base == null) {
            base = getContext().getFilesDir();
        }
        File dir = new File(base, "Kinetix");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    private synchronized int ensureProxyRunning() throws Exception {
        if (serverSocket != null && !serverSocket.isClosed() && proxyPort > 0) {
            return proxyPort;
        }
        serverSocket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
        proxyPort = serverSocket.getLocalPort();
        Thread acceptThread = new Thread(() -> {
            while (serverSocket != null && !serverSocket.isClosed()) {
                try {
                    Socket client = serverSocket.accept();
                    proxyExecutor.execute(() -> handleClient(client));
                } catch (Exception ignored) {
                    break;
                }
            }
        });
        acceptThread.setDaemon(true);
        acceptThread.start();
        return proxyPort;
    }

    private String buildProxyUrl(String target, String ref, String org, boolean forcePlaylist) throws Exception {
        String lower = target.toLowerCase();
        String path = (forcePlaylist || lower.contains(".m3u8")) ? "/hls/playlist.m3u8" : "/hls/seg.ts";
        StringBuilder sb = new StringBuilder();
        sb.append("http://127.0.0.1:").append(proxyPort).append(path).append("?url=")
                .append(URLEncoder.encode(target, "UTF-8"));
        if (ref != null && !ref.isEmpty()) {
            sb.append("&ref=").append(URLEncoder.encode(ref, "UTF-8"));
        }
        if (org != null && !org.isEmpty()) {
            sb.append("&org=").append(URLEncoder.encode(org, "UTF-8"));
        }
        return sb.toString();
    }

    private String buildProxyUrl(String target, String ref, String org) throws Exception {
        return buildProxyUrl(target, ref, org, false);
    }

    private Map<String, String> unwrapProxyUrl(String url, String ref, String org) {
        Map<String, String> out = new HashMap<>();
        out.put("url", url);
        out.put("ref", ref != null ? ref : "");
        out.put("org", org != null ? org : "");
        if (url != null && url.startsWith("http://127.0.0.1:")) {
            int qIdx = url.indexOf('?');
            if (qIdx >= 0) {
                Map<String, String> inner = parseQuery(url.substring(qIdx + 1));
                String innerUrl = inner.get("url");
                if (innerUrl != null && (innerUrl.startsWith("http://") || innerUrl.startsWith("https://"))) {
                    out.put("url", innerUrl);
                    if (out.get("ref").isEmpty() && inner.get("ref") != null) {
                        out.put("ref", inner.get("ref"));
                    }
                    if (out.get("org").isEmpty() && inner.get("org") != null) {
                        out.put("org", inner.get("org"));
                    }
                }
            }
        }
        return out;
    }

    private String resolveUri(String uri, String baseUrl) {
        String u = uri.trim();
        if (u.startsWith("http://") || u.startsWith("https://")) return u;
        if (u.startsWith("//")) return "https:" + u;
        try {
            URL base = new URL(baseUrl);
            if (u.startsWith("/")) {
                return base.getProtocol() + "://" + base.getAuthority() + u;
            }
            String path = base.getPath();
            int slash = path.lastIndexOf('/');
            String dir = slash >= 0 ? path.substring(0, slash + 1) : "/";
            return base.getProtocol() + "://" + base.getAuthority() + dir + u;
        } catch (Exception e) {
            return u;
        }
    }

    private String rewriteM3u8(String playlist, String baseUrl, String ref, String org) {
        Pattern uriPattern = Pattern.compile("URI=\"([^\"]+)\"");
        StringBuilder out = new StringBuilder();
        String[] lines = playlist.split("\\r?\\n");
        boolean nextLineIsPlaylist = false;
        for (String raw : lines) {
            String line = raw.trim();
            if (line.isEmpty()) {
                out.append('\n');
                continue;
            }
            if (line.startsWith("#")) {
                boolean isMediaPlaylistTag = line.startsWith("#EXT-X-MEDIA:")
                        || line.startsWith("#EXT-X-I-FRAME-STREAM-INF:");
                if (line.startsWith("#EXT-X-STREAM-INF:")) {
                    nextLineIsPlaylist = true;
                }
                Matcher m = uriPattern.matcher(raw);
                StringBuffer sb = new StringBuffer();
                while (m.find()) {
                    try {
                        String abs = resolveUri(m.group(1), baseUrl);
                        String proxied = buildProxyUrl(abs, ref, org, isMediaPlaylistTag);
                        m.appendReplacement(sb, Matcher.quoteReplacement("URI=\"" + proxied + "\""));
                    } catch (Exception ignored) {
                        m.appendReplacement(sb, Matcher.quoteReplacement(m.group(0)));
                    }
                }
                m.appendTail(sb);
                out.append(sb).append('\n');
            } else {
                try {
                    String abs = resolveUri(line, baseUrl);
                    out.append(buildProxyUrl(abs, ref, org, nextLineIsPlaylist)).append('\n');
                } catch (Exception e) {
                    out.append(line).append('\n');
                }
                nextLineIsPlaylist = false;
            }
        }
        return out.toString();
    }

    private Map<String, String> parseQuery(String query) {
        Map<String, String> map = new HashMap<>();
        if (query == null) return map;
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                try {
                    String k = URLDecoder.decode(pair.substring(0, eq), "UTF-8");
                    String v = URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                    map.put(k, v);
                } catch (Exception ignored) {
                }
            }
        }
        return map;
    }

    private void writeSimpleResponse(OutputStream out, String status, String body) {
        try {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            String hdr = "HTTP/1.1 " + status + "\r\n"
                    + "Content-Type: text/plain; charset=utf-8\r\n"
                    + "Access-Control-Allow-Origin: *\r\n"
                    + "Content-Length: " + bytes.length + "\r\n"
                    + "Connection: close\r\n\r\n";
            out.write(hdr.getBytes(StandardCharsets.UTF_8));
            out.write(bytes);
            out.flush();
        } catch (Exception ignored) {
        }
    }

    private void handleClient(Socket client) {
        try (Socket sock = client) {
            sock.setTcpNoDelay(true);
            sock.setSoTimeout(20000);
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8));
            OutputStream out = sock.getOutputStream();

            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;

            String method = parts[0];
            String fullPath = parts[1];

            String rangeHeader = null;
            String hLine;
            while ((hLine = reader.readLine()) != null && !hLine.isEmpty()) {
                if (hLine.toLowerCase().startsWith("range:")) {
                    rangeHeader = hLine.substring(6).trim();
                }
            }

            if ("OPTIONS".equalsIgnoreCase(method)) {
                String hdr = "HTTP/1.1 204 No Content\r\n"
                        + "Access-Control-Allow-Origin: *\r\n"
                        + "Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n"
                        + "Access-Control-Allow-Headers: *\r\n"
                        + "Content-Length: 0\r\n"
                        + "Connection: close\r\n\r\n";
                out.write(hdr.getBytes(StandardCharsets.UTF_8));
                out.flush();
                return;
            }

            int qIdx = fullPath.indexOf('?');
            String query = qIdx >= 0 ? fullPath.substring(qIdx + 1) : "";
            Map<String, String> params = parseQuery(query);
            String target = params.get("url");
            String ref = params.get("ref");
            String org = params.get("org");

            if (target == null || (!target.startsWith("http://") && !target.startsWith("https://"))) {
                writeSimpleResponse(out, "400 Bad Request", "Invalid target URL");
                return;
            }

            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(target).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(20000);
                if ("HEAD".equalsIgnoreCase(method)) {
                    conn.setRequestMethod("HEAD");
                }
                conn.setRequestProperty("User-Agent", USER_AGENT);
                // Prevent gzip mismatch between upstream Content-Length and raw bytes
                conn.setRequestProperty("Accept-Encoding", "identity");
                if (ref != null && !ref.isEmpty()) conn.setRequestProperty("Referer", ref);
                if (org != null && !org.isEmpty()) conn.setRequestProperty("Origin", org);
                if (rangeHeader != null && !rangeHeader.isEmpty()) {
                    conn.setRequestProperty("Range", rangeHeader);
                }

                int code = conn.getResponseCode();
                String contentType = conn.getContentType();
                String lowerTarget = target.toLowerCase();
                String lowerCt = contentType != null ? contentType.toLowerCase() : "";
                boolean isM3u8 = lowerTarget.contains(".m3u8") || lowerCt.contains("mpegurl");
                long contentLen = conn.getContentLengthLong();

                if ("HEAD".equalsIgnoreCase(method)) {
                    String reason = code == 206 ? "Partial Content" : code == 200 ? "OK" : "Upstream";
                    String outCt = isM3u8 ? "application/vnd.apple.mpegurl" : "video/mp2t";
                    StringBuilder hdr = new StringBuilder();
                    hdr.append("HTTP/1.1 ").append(code).append(" ").append(reason).append("\r\n");
                    hdr.append("Content-Type: ").append(outCt).append("\r\n");
                    if (contentLen >= 0) {
                        hdr.append("Accept-Ranges: bytes\r\n");
                        hdr.append("Content-Length: ").append(contentLen).append("\r\n");
                    }
                    hdr.append("Cache-Control: no-store\r\n");
                    hdr.append("Access-Control-Allow-Origin: *\r\n");
                    hdr.append("Connection: close\r\n\r\n");
                    out.write(hdr.toString().getBytes(StandardCharsets.UTF_8));
                    out.flush();
                    return;
                }

                InputStream in = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                if (in == null) {
                    writeSimpleResponse(out, code + " Upstream Error", "Empty response");
                    return;
                }

                if (isM3u8 && code >= 200 && code < 300) {
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        baos.write(buf, 0, n);
                    }
                    in.close();
                    String text = baos.toString("UTF-8");
                    String effectiveUrl = conn.getURL() != null ? conn.getURL().toString() : target;
                    String rewritten = rewriteM3u8(text, effectiveUrl, ref, org);
                    byte[] bodyBytes = rewritten.getBytes(StandardCharsets.UTF_8);
                    String hdr = "HTTP/1.1 200 OK\r\n"
                            + "Content-Type: application/vnd.apple.mpegurl\r\n"
                            + "Cache-Control: no-store\r\n"
                            + "Access-Control-Allow-Origin: *\r\n"
                            + "Content-Length: " + bodyBytes.length + "\r\n"
                            + "Connection: close\r\n\r\n";
                    out.write(hdr.getBytes(StandardCharsets.UTF_8));
                    out.write(bodyBytes);
                    out.flush();
                    return;
                }

                // Sniff first bytes in case a CDN hides an M3U8 playlist behind a fake MIME type
                byte[] peek = new byte[16384];
                int firstRead = in.read(peek);
                if (firstRead <= 0) {
                    in.close();
                    writeSimpleResponse(out, code + " Upstream Error", "Empty stream");
                    return;
                }
                if (code >= 200 && code < 300 && firstRead >= 7
                        && peek[0] == '#' && peek[1] == 'E' && peek[2] == 'X'
                        && peek[3] == 'T' && peek[4] == 'M' && peek[5] == '3'
                        && peek[6] == 'U') {
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    baos.write(peek, 0, firstRead);
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        baos.write(buf, 0, n);
                    }
                    in.close();
                    String text = baos.toString("UTF-8");
                    String effectiveUrl = conn.getURL() != null ? conn.getURL().toString() : target;
                    String rewritten = rewriteM3u8(text, effectiveUrl, ref, org);
                    byte[] bodyBytes = rewritten.getBytes(StandardCharsets.UTF_8);
                    String hdr = "HTTP/1.1 200 OK\r\n"
                            + "Content-Type: application/vnd.apple.mpegurl\r\n"
                            + "Cache-Control: no-store\r\n"
                            + "Access-Control-Allow-Origin: *\r\n"
                            + "Content-Length: " + bodyBytes.length + "\r\n"
                            + "Connection: close\r\n\r\n";
                    out.write(hdr.getBytes(StandardCharsets.UTF_8));
                    out.write(bodyBytes);
                    out.flush();
                    return;
                }

                // Normalize disguised CDN MIME types (e.g. image/jpeg, text/html) to video/mp2t
                String outContentType = contentType;
                if (outContentType == null || lowerCt.startsWith("image/")
                        || lowerCt.startsWith("text/html")
                        || lowerCt.startsWith("text/plain")
                        || lowerCt.equals("application/octet-stream")) {
                    outContentType = lowerTarget.contains(".m4s") || lowerTarget.contains(".mp4")
                            ? "video/mp4"
                            : "video/mp2t";
                }

                String reason = code == 206 ? "Partial Content" : code == 200 ? "OK" : "Upstream";
                StringBuilder hdr = new StringBuilder();
                hdr.append("HTTP/1.1 ").append(code).append(" ").append(reason).append("\r\n");
                hdr.append("Content-Type: ").append(outContentType).append("\r\n");
                if (contentLen >= 0) {
                    hdr.append("Accept-Ranges: bytes\r\n");
                    String contentRange = conn.getHeaderField("Content-Range");
                    if (contentRange != null) {
                        hdr.append("Content-Range: ").append(contentRange).append("\r\n");
                    }
                    hdr.append("Content-Length: ").append(contentLen).append("\r\n");
                }
                hdr.append("Cache-Control: no-store\r\n");
                hdr.append("Access-Control-Allow-Origin: *\r\n");
                hdr.append("Connection: close\r\n\r\n");
                out.write(hdr.toString().getBytes(StandardCharsets.UTF_8));

                out.write(peek, 0, firstRead);
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                }
                in.close();
                out.flush();
            } finally {
                if (conn != null) {
                    try {
                        conn.disconnect();
                    } catch (Exception ignored) {
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getContext().getPackageManager().getPackageInfo(pkg, PackageManager.GET_ACTIVITIES);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // ========================================================================
    // Embedded BitTorrent Engine Methods (libtorrent4j)
    // ========================================================================

    private void startDownloadService(String text) {
        try {
            Intent svc = new Intent(getContext(), KinetixDownloadService.class);
            svc.setAction(KinetixDownloadService.ACTION_START);
            svc.putExtra(KinetixDownloadService.EXTRA_TEXT, text);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(svc);
            } else {
                getContext().startService(svc);
            }
        } catch (Exception ignored) {
        }
    }

    private void stopDownloadService() {
        try {
            Intent svc = new Intent(getContext(), KinetixDownloadService.class);
            svc.setAction(KinetixDownloadService.ACTION_STOP);
            getContext().startService(svc);
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void addTorrent(PluginCall call) {
        String gid = call.getString("gid");
        String magnetUri = call.getString("magnetUri");
        if (gid == null || magnetUri == null || !magnetUri.startsWith("magnet:")) {
            call.reject("Invalid gid or magnetUri");
            return;
        }
        executor.execute(() -> {
            try {
                File saveDir = getTorrentDownloadDir();
                AddTorrentParams params = AddTorrentParams.parseMagnetUri(magnetUri);
                params.setSavePath(saveDir.getAbsolutePath());
                params.setStorageMode(StorageMode.STORAGE_MODE_SPARSE);

                TorrentHandle handle;
                Sha1Hash infoHash;
                synchronized (sessionLock) {
                    SessionManager sm = ensureTorrentSession();
                    Sha1Hash existingHash = params.getInfoHashes() != null
                            ? params.getInfoHashes().getBest()
                            : null;
                    handle = existingHash != null ? sm.find(existingHash) : null;
                    if (handle == null || !handle.isValid()) {
                        ErrorCode ec = new ErrorCode(new error_code());
                        handle = torrentSessionHandle.addTorrent(params, ec);
                        if (ec.isError() || handle == null || !handle.isValid()) {
                            call.reject("Failed to add magnet: " + ec.getMessage());
                            return;
                        }
                    }
                    handle.unsetFlags(TorrentFlags.PAUSED);
                    handle.setFlags(TorrentFlags.AUTO_MANAGED);
                    handle.resume();
                    infoHash = handle.infoHash();
                }

                gidToInfoHash.put(gid, infoHash);
                gidToSaveDir.put(gid, saveDir.getAbsolutePath());
                startDownloadService("Downloading torrent in background...");

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("infoHash", infoHash.toHex());
                ret.put("saveDir", saveDir.getAbsolutePath());
                call.resolve(ret);
            } catch (Throwable e) {
                call.reject("Torrent engine error: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void pauseTorrent(PluginCall call) {
        String gid = call.getString("gid");
        if (gid == null) {
            call.resolve(new JSObject().put("ok", false));
            return;
        }
        executor.execute(() -> {
            synchronized (sessionLock) {
                if (torrentSession != null && torrentSession.isRunning()) {
                    Sha1Hash hash = gidToInfoHash.get(gid);
                    if (hash != null) {
                        TorrentHandle h = torrentSession.find(hash);
                        if (h != null && h.isValid()) {
                            h.unsetFlags(TorrentFlags.AUTO_MANAGED);
                            h.pause();
                        }
                    }
                }
            }
            call.resolve(new JSObject().put("ok", true));
        });
    }

    @PluginMethod
    public void resumeTorrent(PluginCall call) {
        String gid = call.getString("gid");
        if (gid == null) {
            call.resolve(new JSObject().put("ok", false));
            return;
        }
        executor.execute(() -> {
            synchronized (sessionLock) {
                if (torrentSession != null && torrentSession.isRunning()) {
                    Sha1Hash hash = gidToInfoHash.get(gid);
                    if (hash != null) {
                        TorrentHandle h = torrentSession.find(hash);
                        if (h != null && h.isValid()) {
                            h.setFlags(TorrentFlags.AUTO_MANAGED);
                            h.resume();
                            startDownloadService("Downloading torrent in background...");
                        }
                    }
                }
            }
            call.resolve(new JSObject().put("ok", true));
        });
    }

    @PluginMethod
    public void removeTorrent(PluginCall call) {
        String gid = call.getString("gid");
        boolean deleteFiles = Boolean.TRUE.equals(call.getBoolean("deleteFiles", false));
        if (gid == null) {
            call.resolve(new JSObject().put("ok", true));
            return;
        }
        executor.execute(() -> {
            Sha1Hash hash = gidToInfoHash.remove(gid);
            gidToSaveDir.remove(gid);
            synchronized (sessionLock) {
                if (hash != null && torrentSession != null && torrentSession.isRunning()) {
                    TorrentHandle h = torrentSession.find(hash);
                    if (h != null && h.isValid()) {
                        if (deleteFiles) {
                            torrentSession.remove(h, SessionHandle.DELETE_FILES);
                        } else {
                            torrentSession.remove(h);
                        }
                    }
                }
            }
            call.resolve(new JSObject().put("ok", true));
        });
    }

    @PluginMethod
    public void getTorrentStats(PluginCall call) {
        executor.execute(() -> {
            JSArray list = new JSArray();
            int activeDownloads = 0;
            try {
                synchronized (sessionLock) {
                    if (torrentSession != null && torrentSession.isRunning()) {
                        for (Map.Entry<String, Sha1Hash> entry : gidToInfoHash.entrySet()) {
                            String gid = entry.getKey();
                            TorrentHandle h = torrentSession.find(entry.getValue());
                            if (h == null || !h.isValid()) continue;
                            TorrentStatus st = h.status();
                            JSObject obj = new JSObject();
                            obj.put("gid", gid);
                            String tName = st.name();
                            obj.put("fileName", tName != null && !tName.isEmpty() ? tName : gid);
                            obj.put("totalLength", st.totalWanted());
                            obj.put("completedLength", st.totalWantedDone());
                            obj.put("progress", Math.min(100.0, st.progress() * 100.0));
                            obj.put("downloadSpeed", st.downloadRate());
                            obj.put("uploadSpeed", st.uploadRate());
                            obj.put("numSeeders", st.numSeeds());
                            obj.put("connections", st.numPeers());
                            obj.put("saveDir", gidToSaveDir.getOrDefault(gid, ""));
                            boolean isFinished = st.isFinished() || st.isSeeding();
                            boolean isPaused = st.flags().and_(TorrentFlags.PAUSED).non_zero();
                            String statusStr = isFinished
                                    ? "complete"
                                    : isPaused
                                    ? "paused"
                                    : "active";
                            if ("active".equals(statusStr)) {
                                activeDownloads++;
                            }
                            if (isFinished && !Boolean.TRUE.equals(gidExported.get(gid))) {
                                gidExported.put(gid, true);
                                // Release open file handles immediately so OS storage & MediaStore
                                // see the finalized file right away without needing an app restart.
                                try {
                                    h.unsetFlags(TorrentFlags.AUTO_MANAGED);
                                    h.pause();
                                } catch (Exception ignored) {
                                }
                                final String fName = tName;
                                final String sDir = gidToSaveDir.getOrDefault(gid, "");
                                executor.execute(() -> {
                                    try {
                                        Thread.sleep(200);
                                    } catch (InterruptedException ignored) {
                                    }
                                    exportTorrentDirToPublicDownloads(sDir, fName);
                                });
                            }
                            obj.put("status", statusStr);
                            obj.put("hasMetadata", st.hasMetadata());
                            list.put(obj);
                        }
                    }
                }
            } catch (Throwable ignored) {
            }
            if (activeDownloads == 0 && !gidToInfoHash.isEmpty()) {
                stopDownloadService();
            }
            JSObject ret = new JSObject();
            ret.put("torrents", list);
            call.resolve(ret);
        });
    }

    // ========================================================================
    // Local HLS Proxy & Native Intent Launchers
    // ========================================================================

    @PluginMethod
    public void startProxy(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        String referer = call.getString("referer", "");
        String origin = call.getString("origin", "");
        try {
            ensureProxyRunning();
            Map<String, String> unwrapped = unwrapProxyUrl(url, referer, origin);
            String proxyUrl = buildProxyUrl(
                    unwrapped.get("url"),
                    unwrapped.get("ref"),
                    unwrapped.get("org")
            );
            JSObject ret = new JSObject();
            ret.put("proxyUrl", proxyUrl);
            ret.put("port", proxyPort);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to start local HLS proxy: " + e.getMessage());
        }
    }

    @PluginMethod
    public void playVideo(PluginCall call) {
        String url = call.getString("url");
        String title = call.getString("title", "Kinetix Video");
        String player = call.getString("player", "");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW);
            String mimeType = url.toLowerCase().contains(".m3u8")
                    ? "application/vnd.apple.mpegurl"
                    : "video/*";
            intent.setDataAndType(Uri.parse(url), mimeType);
            intent.putExtra("title", title);
            intent.putExtra("from_start", true);
            intent.putExtra("http-user-agent", USER_AGENT);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            String targetPkg = null;
            if ("vlc".equals(player) && isPackageInstalled("org.videolan.vlc")) {
                targetPkg = "org.videolan.vlc";
                intent.setPackage(targetPkg);
            } else if ("mpv".equals(player) && isPackageInstalled("is.xyz.mpv")) {
                targetPkg = "is.xyz.mpv";
                intent.setPackage(targetPkg);
            }

            final String finalPkg = targetPkg;
            final Intent launchIntent = finalPkg != null
                    ? intent
                    : Intent.createChooser(intent, "Open video with")
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    try {
                        getActivity().startActivity(launchIntent);
                    } catch (Exception ex) {
                        // Explicit component fallback for Android 13+ VLC router issues
                        if ("org.videolan.vlc".equals(finalPkg)) {
                            try {
                                Intent direct = new Intent(launchIntent);
                                direct.setComponent(new ComponentName(
                                        "org.videolan.vlc",
                                        "org.videolan.vlc.gui.video.VideoPlayerActivity"
                                ));
                                getActivity().startActivity(direct);
                            } catch (Exception ignored) {
                            }
                        }
                    }
                });
            } else {
                getContext().startActivity(launchIntent);
            }

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("usedPackage", finalPkg != null ? finalPkg : "chooser");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No video player found on device: " + e.getMessage());
        }
    }

    // ========================================================================
    // Public Downloads Export & File/Folder Opener (Scoped Storage Safe)
    // ========================================================================

    private String guessMimeType(String name) {
        String ext = MimeTypeMap.getFileExtensionFromUrl(name);
        if (ext == null || ext.isEmpty()) {
            int dot = name.lastIndexOf('.');
            if (dot >= 0 && dot < name.length() - 1) {
                ext = name.substring(dot + 1).toLowerCase();
            }
        }
        if (ext != null && !ext.isEmpty()) {
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase());
            if (mime != null) return mime;
        }
        return "application/octet-stream";
    }

    private File resolveLocalFile(String rawPath) {
        if (rawPath == null || rawPath.isEmpty()) return null;
        String clean = rawPath;
        if (clean.startsWith("file://")) {
            try {
                clean = Uri.parse(clean).getPath();
            } catch (Exception ignored) {
                clean = clean.substring(7);
            }
        }
        if (clean == null || clean.isEmpty()) return null;
        File f = new File(clean);
        if (f.exists()) return f;
        // Check inside internal files/Kinetix
        File internal = new File(getContext().getFilesDir(), clean.replaceFirst("^/+", ""));
        if (internal.exists()) return internal;
        // Check inside external app Download/Kinetix
        File ext = new File(getTorrentDownloadDir(), f.getName());
        if (ext.exists()) return ext;
        return null;
    }

    private boolean existsInMediaStoreDownloads(String displayName) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false;
        ContentResolver cr = getContext().getContentResolver();
        String selection = MediaStore.Downloads.DISPLAY_NAME + "=? AND "
                + MediaStore.Downloads.RELATIVE_PATH + " LIKE ?";
        String[] args = new String[]{displayName, "%Download/Kinetix%"};
        try (Cursor c = cr.query(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                new String[]{MediaStore.Downloads._ID},
                selection,
                args,
                null
        )) {
            return c != null && c.moveToFirst();
        } catch (Exception ignored) {
            return false;
        }
    }

    private String copyFileToPublicDownloads(File src, String desiredName) throws Exception {
        if (src == null || !src.exists() || !src.isFile()) {
            throw new Exception("Source file not found");
        }
        String displayName = (desiredName != null && !desiredName.trim().isEmpty())
                ? desiredName.trim()
                : src.getName();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            if (existsInMediaStoreDownloads(displayName)) {
                return "Downloads/Kinetix/" + displayName;
            }
            ContentResolver cr = getContext().getContentResolver();
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, displayName);
            cv.put(MediaStore.Downloads.MIME_TYPE, guessMimeType(displayName));
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Kinetix");
            cv.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) {
                throw new Exception("Could not create entry in Downloads/Kinetix");
            }
            try (InputStream in = new FileInputStream(src);
                 OutputStream out = cr.openOutputStream(uri)) {
                if (out == null) throw new Exception("Could not open Downloads stream");
                byte[] buf = new byte[32768];
                int n;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                }
                out.flush();
            } catch (Exception e) {
                cr.delete(uri, null, null);
                throw e;
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            cr.update(uri, done, null, null);
            cr.notifyChange(uri, null);
            cr.notifyChange(MediaStore.Downloads.EXTERNAL_CONTENT_URI, null);

            // Explicitly trigger MediaScanner so OEM File Managers refresh immediately
            try {
                File pubFile = new File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                        "Kinetix/" + displayName
                );
                MediaScannerConnection.scanFile(
                        getContext(),
                        new String[]{pubFile.getAbsolutePath()},
                        new String[]{guessMimeType(displayName)},
                        null
                );
            } catch (Exception ignored) {
            }
            return "Downloads/Kinetix/" + displayName;
        } else {
            File pub = new File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    "Kinetix"
            );
            if (!pub.exists()) pub.mkdirs();
            File dest = new File(pub, displayName);
            if (!dest.exists()) {
                try (InputStream in = new FileInputStream(src);
                     OutputStream out = new FileOutputStream(dest)) {
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    out.flush();
                }
                MediaScannerConnection.scanFile(
                        getContext(),
                        new String[]{dest.getAbsolutePath()},
                        new String[]{guessMimeType(displayName)},
                        null
                );
            }
            return dest.getAbsolutePath();
        }
    }

    private void exportTorrentDirToPublicDownloads(String saveDir, String targetName) {
        try {
            File root = (saveDir != null && !saveDir.isEmpty())
                    ? new File(saveDir)
                    : getTorrentDownloadDir();
            if (!root.exists()) return;
            File candidate = (targetName != null && !targetName.isEmpty())
                    ? new File(root, targetName)
                    : root;
            if (!candidate.exists()) candidate = root;
            exportRecursive(candidate);
        } catch (Exception ignored) {
        }
    }

    private void exportRecursive(File node) {
        if (node == null || !node.exists()) return;
        if (node.isDirectory()) {
            File[] children = node.listFiles();
            if (children != null) {
                for (File child : children) {
                    exportRecursive(child);
                }
            }
        } else if (node.length() > 0 && !node.getName().endsWith(".parts")) {
            try {
                copyFileToPublicDownloads(node, node.getName());
            } catch (Exception ignored) {
            }
        }
    }

    @PluginMethod
    public void exportToDownloads(PluginCall call) {
        String rawPath = call.getString("path");
        String fileName = call.getString("fileName");
        if (rawPath == null || rawPath.isEmpty()) {
            call.reject("Missing file path");
            return;
        }
        executor.execute(() -> {
            try {
                File src = resolveLocalFile(rawPath);
                if (src == null) {
                    call.reject("Downloaded file not found");
                    return;
                }
                String loc = copyFileToPublicDownloads(src, fileName);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("location", loc);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Export failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void openFileOrFolder(PluginCall call) {
        String rawPath = call.getString("path", "");
        executor.execute(() -> {
            try {
                // Ensure any finished files in app-specific Download/Kinetix are visible
                // in public Downloads/Kinetix before opening the folder.
                File f = resolveLocalFile(rawPath);
                if (f != null && f.isFile()) {
                    try {
                        copyFileToPublicDownloads(f, f.getName());
                    } catch (Exception ignored) {
                    }
                    Uri contentUri = FileProvider.getUriForFile(
                            getContext(),
                            getContext().getPackageName() + ".fileprovider",
                            f
                    );
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                    viewIntent.setDataAndType(contentUri, guessMimeType(f.getName()));
                    viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    Intent chooser = Intent.createChooser(viewIntent, "Open downloaded file");
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    launchOnUi(chooser);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("location", "Downloads/Kinetix/" + f.getName());
                    call.resolve(ret);
                    return;
                }

                // Fallback: open the device's public Downloads viewer
                Intent downloadsIntent = new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
                downloadsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                launchOnUi(downloadsIntent);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("location", "Downloads/Kinetix");
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Could not open downloads folder: " + e.getMessage());
            }
        });
    }

    private void launchOnUi(Intent intent) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        } else {
            getContext().startActivity(intent);
        }
    }

    @PluginMethod
    public void openMagnet(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing magnet url");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No torrent app found on device.");
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopDownloadService();
        try {
            Intent svc = new Intent(getContext(), KinetixProxyService.class);
            svc.setAction(KinetixProxyService.ACTION_STOP);
            getContext().startService(svc);
        } catch (Exception ignored) {
        }
        try {
            synchronized (sessionLock) {
                torrentSessionHandle = null;
                if (torrentSession != null && torrentSession.isRunning()) {
                    torrentSession.stop();
                }
                torrentSession = null;
            }
        } catch (Exception ignored) {
        }
        try {
            if (serverSocket != null && !serverSocket.isClosed()) {
                serverSocket.close();
            }
        } catch (Exception ignored) {
        }
        executor.shutdownNow();
        proxyExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
