package com.medicare.mobile

import android.app.Activity
import android.content.Context
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.provider.OpenableColumns
import android.os.Build
import java.io.ByteArrayOutputStream
import java.io.InputStream
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val channelName = "com.medicare.mobile/profile_image"
    private val connectivityMethodChannelName = "com.medicare.mobile/connectivity"
    private val connectivityEventChannelName =
        "com.medicare.mobile/connectivity_events"
    private val imagePickRequestCode = 2468
    private val consultationAttachmentPickRequestCode = 2469
    private val adminCsvSaveRequestCode = 2470
    private var pendingImageResult: MethodChannel.Result? = null
    private var pendingAttachmentResult: MethodChannel.Result? = null
    private var pendingAdminCsvResult: MethodChannel.Result? = null
    private var pendingAttachmentMaxBytes = 0
    private var pendingAdminCsvContents: String? = null
    private var connectivityManager: ConnectivityManager? = null
    private var connectivityCallback: ConnectivityManager.NetworkCallback? = null
    private var connectivityEventSink: EventChannel.EventSink? = null

    companion object {
        private const val maxProfileImageBytes = 400_000
        private val supportedImageTypes = setOf("image/png", "image/jpeg", "image/webp")
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        connectivityManager =
            getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName)
            .setMethodCallHandler { call, result ->
                if (call.method != "pickProfileImage") {
                    result.notImplemented()
                    return@setMethodCallHandler
                }
                if (pendingImageResult != null || pendingAttachmentResult != null ||
                    pendingAdminCsvResult != null
                ) {
                    result.error("picker_busy", "Pemilih foto sedang digunakan.", null)
                    return@setMethodCallHandler
                }

                pendingImageResult = result
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "image/*"
                    putExtra(
                        Intent.EXTRA_MIME_TYPES,
                        arrayOf("image/png", "image/jpeg", "image/webp"),
                    )
                }
                try {
                    startActivityForResult(intent, imagePickRequestCode)
                } catch (error: ActivityNotFoundException) {
                    pendingImageResult = null
                    result.error("picker_unavailable", error.message, null)
                }
            }
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            "com.medicare.mobile/attachments",
        ).setMethodCallHandler { call, result ->
            if (call.method != "pickConsultationAttachment") {
                result.notImplemented()
                return@setMethodCallHandler
            }
            if (pendingImageResult != null || pendingAttachmentResult != null ||
                pendingAdminCsvResult != null
            ) {
                result.error("picker_busy", "Pemilih file sedang digunakan.", null)
                return@setMethodCallHandler
            }

            val maxBytes = call.argument<Int>("maxBytes")
            if (maxBytes == null || maxBytes <= 0) {
                result.error("invalid_size", "Batas ukuran file tidak valid.", null)
                return@setMethodCallHandler
            }
            pendingAttachmentMaxBytes = maxBytes
            pendingAttachmentResult = result
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
                putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf("image/png", "image/jpeg", "image/webp", "application/pdf"),
                )
            }
            try {
                startActivityForResult(intent, consultationAttachmentPickRequestCode)
            } catch (error: ActivityNotFoundException) {
                pendingAttachmentResult = null
                result.error("picker_unavailable", error.message, null)
            }
        }
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            "com.medicare.mobile/admin_csv",
        ).setMethodCallHandler { call, result ->
            if (call.method != "saveCsv") {
                result.notImplemented()
                return@setMethodCallHandler
            }
            if (pendingImageResult != null || pendingAttachmentResult != null ||
                pendingAdminCsvResult != null
            ) {
                result.error("picker_busy", "Pemilih file sedang digunakan.", null)
                return@setMethodCallHandler
            }

            val filename = call.argument<String>("filename")
            val contents = call.argument<String>("contents")
            if (filename.isNullOrBlank() || !filename.endsWith(".csv") || contents == null) {
                result.error("invalid_csv", "Data ekspor CSV tidak valid.", null)
                return@setMethodCallHandler
            }

            pendingAdminCsvContents = contents
            pendingAdminCsvResult = result
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "text/csv"
                putExtra(Intent.EXTRA_TITLE, filename)
            }
            try {
                startActivityForResult(intent, adminCsvSaveRequestCode)
            } catch (error: ActivityNotFoundException) {
                clearPendingAdminCsv()
                result.error("saver_unavailable", error.message, null)
            }
        }
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            connectivityMethodChannelName,
        ).setMethodCallHandler { call, result ->
            if (call.method == "getConnectivityStatus") {
                result.success(readConnectivityStatus())
            } else {
                result.notImplemented()
            }
        }
        EventChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            connectivityEventChannelName,
        ).setStreamHandler(object : EventChannel.StreamHandler {
            override fun onListen(
                arguments: Any?,
                events: EventChannel.EventSink,
            ) {
                connectivityEventSink = events
                registerConnectivityCallback()
                events.success(readConnectivityStatus())
            }

            override fun onCancel(arguments: Any?) {
                unregisterConnectivityCallback()
                connectivityEventSink = null
            }
        })
    }

    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        unregisterConnectivityCallback()
        connectivityEventSink = null
        super.cleanUpFlutterEngine(flutterEngine)
    }

    private fun registerConnectivityCallback() {
        val manager = connectivityManager ?: return
        if (connectivityCallback != null) return

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                publishConnectivityStatus()
            }

            override fun onLost(network: Network) {
                publishConnectivityStatus()
            }

            override fun onCapabilitiesChanged(
                network: Network,
                networkCapabilities: NetworkCapabilities,
            ) {
                publishConnectivityStatus()
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            manager.registerDefaultNetworkCallback(callback)
        } else {
            val request = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            manager.registerNetworkCallback(request, callback)
        }
        connectivityCallback = callback
    }

    private fun unregisterConnectivityCallback() {
        val manager = connectivityManager
        val callback = connectivityCallback
        if (manager != null && callback != null) {
            manager.unregisterNetworkCallback(callback)
        }
        connectivityCallback = null
    }

    private fun publishConnectivityStatus() {
        val status = readConnectivityStatus()
        runOnUiThread {
            connectivityEventSink?.success(status)
        }
    }

    @Suppress("DEPRECATION")
    private fun readConnectivityStatus(): String {
        val manager = connectivityManager ?: return "offline"
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return if (manager.activeNetworkInfo?.isConnectedOrConnecting == true) {
                "online"
            } else {
                "offline"
            }
        }

        val network = manager.activeNetwork ?: return "offline"
        val capabilities = manager.getNetworkCapabilities(network) ?: return "offline"
        return if (
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        ) {
            "online"
        } else {
            "offline"
        }
    }

    @Deprecated("Deprecated in Android")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == consultationAttachmentPickRequestCode) {
            handleConsultationAttachmentResult(resultCode, data)
            return
        }
        if (requestCode == adminCsvSaveRequestCode) {
            handleAdminCsvSaveResult(resultCode, data)
            return
        }
        if (requestCode != imagePickRequestCode) return

        val result = pendingImageResult ?: return
        pendingImageResult = null
        if (resultCode != Activity.RESULT_OK) {
            result.success(null)
            return
        }

        val uri: Uri = data?.data ?: run {
            result.error("missing_uri", "Foto yang dipilih tidak tersedia.", null)
            return
        }
        try {
            val mimeType = contentResolver.getType(uri).orEmpty()
            if (mimeType !in supportedImageTypes) {
                result.success(mapOf("mimeType" to mimeType, "bytes" to byteArrayOf()))
                return
            }
            val sourceLength = contentResolver.openAssetFileDescriptor(uri, "r")
                ?.use { it.length }
            if (sourceLength != null && sourceLength > maxProfileImageBytes) {
                result.success(mapOf("mimeType" to mimeType, "isTooLarge" to true))
                return
            }
            val input = contentResolver.openInputStream(uri)
                ?: throw IllegalStateException("Foto yang dipilih tidak dapat dibaca.")
            val bytes = input.use { readProfileImage(it) }
            if (bytes == null) {
                result.success(mapOf("mimeType" to mimeType, "isTooLarge" to true))
                return
            }
            result.success(mapOf("mimeType" to mimeType, "bytes" to bytes))
        } catch (error: Exception) {
            result.error("read_failed", error.message, null)
        }
    }

    private fun handleConsultationAttachmentResult(resultCode: Int, data: Intent?) {
        val result = pendingAttachmentResult ?: return
        pendingAttachmentResult = null
        if (resultCode != Activity.RESULT_OK) {
            result.success(null)
            return
        }

        val uri = data?.data
        if (uri == null) {
            result.error("missing_uri", "Lampiran yang dipilih tidak tersedia.", null)
            return
        }

        try {
            val mimeType = contentResolver.getType(uri).orEmpty()
            if (
                mimeType !in setOf(
                    "image/png",
                    "image/jpeg",
                    "image/webp",
                    "application/pdf",
                )
            ) {
                result.error("unsupported_type", "Format lampiran tidak didukung.", null)
                return
            }
            val name = contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME),
                null,
                null,
                null,
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    cursor.getString(
                        cursor.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME),
                    )
                } else {
                    null
                }
            } ?: "lampiran"
            val sourceLength = contentResolver.openAssetFileDescriptor(uri, "r")
                ?.use { it.length }
            if (sourceLength != null && sourceLength > pendingAttachmentMaxBytes) {
                result.success(mapOf("isTooLarge" to true))
                return
            }
            val input = contentResolver.openInputStream(uri)
                ?: throw IllegalStateException("Lampiran yang dipilih tidak dapat dibaca.")
            val bytes = input.use { readLimited(it, pendingAttachmentMaxBytes) }
            if (bytes == null) {
                result.success(mapOf("isTooLarge" to true))
                return
            }
            result.success(mapOf("name" to name, "mimeType" to mimeType, "bytes" to bytes))
        } catch (error: Exception) {
            result.error("read_failed", error.message, null)
        }
    }

    private fun handleAdminCsvSaveResult(resultCode: Int, data: Intent?) {
        val result = pendingAdminCsvResult ?: return
        val contents = pendingAdminCsvContents
        clearPendingAdminCsv()
        if (resultCode != Activity.RESULT_OK) {
            result.success(null)
            return
        }

        val uri = data?.data
        if (uri == null) {
            result.error("missing_uri", "Lokasi penyimpanan CSV tidak tersedia.", null)
            return
        }

        try {
            val output = contentResolver.openOutputStream(uri, "wt")
                ?: throw IllegalStateException("File CSV tidak dapat dibuka untuk ditulis.")
            output.use { stream ->
                stream.write((contents ?: "").toByteArray(Charsets.UTF_8))
                stream.flush()
            }
            result.success(uri.toString())
        } catch (error: Exception) {
            result.error("write_failed", error.message, null)
        }
    }

    private fun clearPendingAdminCsv() {
        pendingAdminCsvResult = null
        pendingAdminCsvContents = null
    }

    private fun readProfileImage(input: InputStream): ByteArray? {
        return readLimited(input, maxProfileImageBytes)
    }

    private fun readLimited(input: InputStream, maxBytes: Int): ByteArray? {
        val output = ByteArrayOutputStream(maxBytes)
        val buffer = ByteArray(8_192)
        var totalBytes = 0

        while (true) {
            val remainingWithOverflowCheck = maxBytes + 1 - totalBytes
            val bytesRead = input.read(
                buffer,
                0,
                minOf(buffer.size, remainingWithOverflowCheck),
            )
            if (bytesRead < 0) return output.toByteArray()

            totalBytes += bytesRead
            if (totalBytes > maxBytes) return null
            output.write(buffer, 0, bytesRead)
        }
    }
}
