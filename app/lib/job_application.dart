import 'plan_info.dart';

Uri? jobApplicationSourceUri(Object? value) {
  final uri = planWebUri(value);
  if (uri == null ||
      uri.path.endsWith('/docs/mockups/opportunity-info.html') ||
      uri.host.endsWith('.invalid') ||
      uri.host.endsWith('.test')) {
    return null;
  }
  return uri;
}

String jobApplicationDemoUrl(String baseUrl, String title) =>
    '$baseUrl/docs/mockups/job-application.html#title=${Uri.encodeComponent(title)}';
