package com.kinetix.mediamanager;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Environment;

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
import org.libtorrent4j.Sha1Hash;
import org.libtorrent4j.TorrentFlags;
import org.libtorrent4j.TorrentHandle;
import org.libtorrent4j.TorrentStatus;
import org.libtorrent4j.swig.error_code;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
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

    // Embedded standalone BitTorrent engine (libtorrent4j)
    private SessionManager torrentSession;
    private final Map<String, Sha1Hash> gidToInfoHash = new ConcurrentHashMap<>();
    private final Map<String, String> gidToSaveDir = new ConcurrentHashMap<>();

    private synchronized SessionManager ensureTorrentSession() {
        if (torrentSession == null) {
            torrentSession = new SessionManager();
            torrentSession.start();
        } else if (!torrentSession.isRunning()) {
            torrentSession.start();
        }
        return torrentSession;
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
                    executor.execute(() -> handleClient(client));
                } catch (Exception ignored) {
                    break;
                }
            }
        });
        acceptThread.setDaemon(true);
        acceptThread.start();
        return proxyPort;
    }

    private String buildProxyUrl(String target, String ref, String org) throws Exception {
        StringBuilder sb = new StringBuilder();
        sb.append("http://127.0.0.1:").append(proxyPort).append("/hls?url=")
                .append(URLEncoder.encode(target, "UTF-8"));
        if (ref != null && !ref.isEmpty()) {
            sb.append("&ref=").append(URLEncoder.encode(ref, "UTF-8"));
        }
        if (org != null && !org.isEmpty()) {
            sb.append("&org=").append(URLEncoder.encode(org, "UTF-8"));
        }
        return sb.toString();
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
        for (String raw : lines) {
            String line = raw.trim();
            if (line.isEmpty()) {
                out.append('\n');
                continue;
            }
            if (line.startsWith("#")) {
                Matcher m = uriPattern.matcher(raw);
                StringBuffer sb = new StringBuffer();
                while (m.find()) {
                    try {
                        String abs = resolveUri(m.group(1), baseUrl);
                        String proxied = buildProxyUrl(abs, ref, org);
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
                    out.append(buildProxyUrl(abs, ref, org)).append('\n');
                } catch (Exception e) {
                    out.append(line).append('\n');
                }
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
        try (Socket sock = client;
             BufferedReader reader = new BufferedReader(
                     new InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8));
             OutputStream out = sock.getOutputStream()) {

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

            HttpURLConnection conn = (HttpURLConnection) new URL(target).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            if (ref != null && !ref.isEmpty()) conn.setRequestProperty("Referer", ref);
            if (org != null && !org.isEmpty()) conn.setRequestProperty("Origin", org);
            if (rangeHeader != null && !rangeHeader.isEmpty()) {
                conn.setRequestProperty("Range", rangeHeader);
            }

            int code = conn.getResponseCode();
            String contentType = conn.getContentType();
            boolean isM3u8 = target.toLowerCase().contains(".m3u8")
                    || (contentType != null && contentType.toLowerCase().contains("mpegurl"));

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
                        + "Access-Control-Allow-Origin: *\r\n"
                        + "Content-Length: " + bodyBytes.length + "\r\n"
                        + "Connection: close\r\n\r\n";
                out.write(hdr.getBytes(StandardCharsets.UTF_8));
                out.write(bodyBytes);
                out.flush();
                return;
            }

            String reason = code == 206 ? "Partial Content" : code == 200 ? "OK" : "Upstream";
            StringBuilder hdr = new StringBuilder();
            hdr.append("HTTP/1.1 ").append(code).append(" ").append(reason).append("\r\n");
            if (contentType != null) {
                hdr.append("Content-Type: ").append(contentType).append("\r\n");
            }
            hdr.append("Accept-Ranges: bytes\r\n");
            String contentRange = conn.getHeaderField("Content-Range");
            if (contentRange != null) {
                hdr.append("Content-Range: ").append(contentRange).append("\r\n");
            }
            long contentLen = conn.getContentLengthLong();
            if (contentLen >= 0) {
                hdr.append("Content-Length: ").append(contentLen).append("\r\n");
            }
            hdr.append("Access-Control-Allow-Origin: *\r\n");
            hdr.append("Connection: close\r\n\r\n");
            out.write(hdr.toString().getBytes(StandardCharsets.UTF_8));

            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            in.close();
            out.flush();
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
                SessionManager sm = ensureTorrentSession();
                File saveDir = getTorrentDownloadDir();
                AddTorrentParams params = AddTorrentParams.parseMagnetUri(magnetUri);
                params.setSavePath(saveDir.getAbsolutePath());
                ErrorCode ec = new ErrorCode(new error_code());
                SessionHandle sh = new SessionHandle(sm.swig());
                TorrentHandle handle = sh.addTorrent(params, ec);
                if (ec.isError() || handle == null || !handle.isValid()) {
                    call.reject("Failed to add magnet: " + ec.getMessage());
                    return;
                }
                handle.unsetFlags(TorrentFlags.PAUSED);
                handle.resume();
                gidToInfoHash.put(gid, handle.infoHash());
                gidToSaveDir.put(gid, saveDir.getAbsolutePath());

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("infoHash", handle.infoHash().toHex());
                ret.put("saveDir", saveDir.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Torrent engine error: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void pauseTorrent(PluginCall call) {
        String gid = call.getString("gid");
        if (gid == null || torrentSession == null) {
            call.resolve(new JSObject().put("ok", false));
            return;
        }
        Sha1Hash hash = gidToInfoHash.get(gid);
        if (hash != null) {
            TorrentHandle h = torrentSession.find(hash);
            if (h != null && h.isValid()) {
                h.unsetFlags(TorrentFlags.AUTO_MANAGED);
                h.pause();
            }
        }
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void resumeTorrent(PluginCall call) {
        String gid = call.getString("gid");
        if (gid == null || torrentSession == null) {
            call.resolve(new JSObject().put("ok", false));
            return;
        }
        Sha1Hash hash = gidToInfoHash.get(gid);
        if (hash != null) {
            TorrentHandle h = torrentSession.find(hash);
            if (h != null && h.isValid()) {
                h.setFlags(TorrentFlags.AUTO_MANAGED);
                h.resume();
            }
        }
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void removeTorrent(PluginCall call) {
        String gid = call.getString("gid");
        boolean deleteFiles = Boolean.TRUE.equals(call.getBoolean("deleteFiles", false));
        if (gid == null || torrentSession == null) {
            call.resolve(new JSObject().put("ok", true));
            return;
        }
        Sha1Hash hash = gidToInfoHash.remove(gid);
        gidToSaveDir.remove(gid);
        if (hash != null) {
            TorrentHandle h = torrentSession.find(hash);
            if (h != null && h.isValid()) {
                if (deleteFiles) {
                    torrentSession.remove(h, SessionHandle.DELETE_FILES);
                } else {
                    torrentSession.remove(h);
                }
            }
        }
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void getTorrentStats(PluginCall call) {
        JSArray list = new JSArray();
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
                boolean isPaused = st.flags().and_(TorrentFlags.PAUSED).non_zero();
                String statusStr = st.isFinished() || st.isSeeding()
                        ? "complete"
                        : isPaused
                        ? "paused"
                        : "active";
                obj.put("status", statusStr);
                obj.put("hasMetadata", st.hasMetadata());
                list.put(obj);
            }
        }
        JSObject ret = new JSObject();
        ret.put("torrents", list);
        call.resolve(ret);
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
            String proxyUrl = buildProxyUrl(url, referer, origin);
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
            intent.setDataAndType(Uri.parse(url), "video/*");
            intent.putExtra("title", title);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            String targetPkg = null;
            if ("vlc".equals(player) && isPackageInstalled("org.videolan.vlc")) {
                targetPkg = "org.videolan.vlc";
            } else if ("mpv".equals(player) && isPackageInstalled("is.xyz.mpv")) {
                targetPkg = "is.xyz.mpv";
            }

            if (targetPkg != null) {
                intent.setPackage(targetPkg);
                getContext().startActivity(intent);
            } else {
                Intent chooser = Intent.createChooser(intent, "Open video with");
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(chooser);
            }

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("usedPackage", targetPkg != null ? targetPkg : "chooser");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No video player found on device: " + e.getMessage());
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
        try {
            if (torrentSession != null && torrentSession.isRunning()) {
                torrentSession.stop();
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
        super.handleOnDestroy();
    }
}
