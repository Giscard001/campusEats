/// Configuration de l'application injectée via `--dart-define`.
class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    required this.useMocks,
  });

  factory AppConfig.fromEnvironment() {
    const apiBaseUrl = String.fromEnvironment('API_BASE_URL');
    const useMocks = bool.fromEnvironment('USE_MOCKS');
    return const AppConfig(
      apiBaseUrl: apiBaseUrl,
      useMocks: useMocks,
    );
  }

  final String apiBaseUrl;
  final bool useMocks;

  /// Résout une URL média relative (ex: `/uploads/dishes/...`) avec [apiBaseUrl].
  String? resolveMediaUrl(String? rawUrl) {
    if (rawUrl == null) return null;
    final trimmed = rawUrl.trim();
    if (trimmed.isEmpty) return null;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    final base = apiBaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    if (base.isEmpty) return null;
    final path = trimmed.startsWith('/') ? trimmed : '/$trimmed';
    return '$base$path';
  }

  void validate() {
    if (!useMocks && apiBaseUrl.trim().isEmpty) {
      throw StateError(
        'API_BASE_URL est requis lorsque USE_MOCKS=false. '
        'Passez --dart-define=API_BASE_URL=https://... ou --dart-define=USE_MOCKS=true.',
      );
    }
  }
}
