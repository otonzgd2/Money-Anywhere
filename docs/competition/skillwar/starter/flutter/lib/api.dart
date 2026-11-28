import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:path_provider/path_provider.dart';

const apiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://127.0.0.1:8080',
);

class ApiException implements Exception {
  const ApiException(this.status, this.code, this.message);

  final int status;
  final String code;
  final String message;
}

class Api {
  Api({required this.deviceId, String baseUrl = apiBaseUrl})
    : baseUrl = Uri.parse(baseUrl) {
    if (!['http', 'https'].contains(this.baseUrl.scheme) ||
        this.baseUrl.host.isEmpty ||
        this.baseUrl.userInfo.isNotEmpty ||
        this.baseUrl.hasQuery ||
        this.baseUrl.hasFragment ||
        !['', '/'].contains(this.baseUrl.path)) {
      throw ArgumentError.value(baseUrl, 'baseUrl', 'Expected an HTTP origin');
    }
  }

  static const _timeout = Duration(seconds: 8);
  final Uri baseUrl;
  final String deviceId;
  HttpClient? _http;

  static Future<Api> open() async {
    final support = await getApplicationSupportDirectory();
    final file = File('${support.path}/device-id');
    if (await file.exists()) {
      final saved = (await file.readAsString()).trim();
      if (RegExp(r'^device-[a-f0-9]{32}$').hasMatch(saved)) {
        return Api(deviceId: saved);
      }
    }
    final random = Random.secure();
    final id = List.generate(
      16,
      (_) => random.nextInt(256),
    ).map((value) => value.toRadixString(16).padLeft(2, '0')).join();
    await file.writeAsString('device-$id', flush: true);
    return Api(deviceId: 'device-$id');
  }

  Future<Map<String, dynamic>> get(String path) => send('GET', path);

  Future<Map<String, dynamic>> send(
    String method,
    String path, {
    Object? body,
    Map<String, String> headers = const {},
  }) async {
    final target = baseUrl.resolve(path);
    if (target.scheme != baseUrl.scheme ||
        target.origin != baseUrl.origin ||
        target.userInfo.isNotEmpty) {
      throw ArgumentError.value(path, 'path', 'Expected an API path');
    }
    HttpClientRequest? request;
    Future<Map<String, dynamic>> perform() async {
      final http = _http ??= HttpClient()..connectionTimeout = _timeout;
      final outgoing = await http.openUrl(method, target);
      request = outgoing;
      outgoing.followRedirects = false;
      headers.forEach(outgoing.headers.set);
      outgoing.headers
        ..set(HttpHeaders.acceptHeader, 'application/json')
        ..set('X-Device-Id', deviceId);
      if (body != null) {
        outgoing.headers.contentType = ContentType.json;
        outgoing.write(jsonEncode(body));
      }
      final response = await outgoing.close();
      final text = await response.transform(utf8.decoder).join();
      if (response.statusCode == HttpStatus.noContent) return {};
      final Object? decoded;
      try {
        decoded = jsonDecode(text);
      } on FormatException {
        throw ApiException(
          response.statusCode,
          'INVALID_RESPONSE',
          'อ่านคำตอบจาก API ไม่ได้',
        );
      }
      if (decoded is! Map<String, dynamic>) {
        throw ApiException(
          response.statusCode,
          'INVALID_RESPONSE',
          'อ่านคำตอบจาก API ไม่ได้',
        );
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiException(
          response.statusCode,
          decoded['code'] is String ? decoded['code'] : 'HTTP_ERROR',
          decoded['message'] is String
              ? decoded['message']
              : 'API ไม่พร้อมใช้งาน',
        );
      }
      return decoded;
    }

    return perform().timeout(
      _timeout,
      onTimeout: () {
        request?.abort();
        throw const ApiException(0, 'TIMEOUT', 'API ตอบช้าเกินไป');
      },
    );
  }

  void close() => _http?.close(force: true);
}
