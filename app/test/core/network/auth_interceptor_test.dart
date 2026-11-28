import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:campuseats/core/network/auth_interceptor.dart';
import 'package:campuseats/core/storage/secure_token_storage.dart';

class MockTokenStorage implements TokenStorage {
  int refreshCallCount = 0;
  String? accessToken = 'initial_access_token';
  String? refreshToken = 'initial_refresh_token';

  @override
  Future<String?> getAccessToken() async => accessToken;

  @override
  Future<String?> getRefreshToken() async => refreshToken;

  @override
  Future<void> saveTokens(
      {required String accessToken, required String refreshToken}) async {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }

  @override
  Future<void> clearTokens() async {
    accessToken = null;
    refreshToken = null;
  }

  @override
  Future<void> clear() async {
    accessToken = null;
    refreshToken = null;
  }

  @override
  Future<bool> hasTokens() async => accessToken != null;

  @override
  Future<String?> getFcmToken() async => null;

  @override
  Future<void> saveFcmToken(String token) async {}

  @override
  Future<void> clearFcmToken() async {}

  @override
  void notifySessionExpired() {}

  @override
  Stream<void> get sessionExpiredStream => const Stream.empty();
}

void main() {
  group('AuthInterceptor', () {
    test('adds Bearer token to request headers', () async {
      final tokenStorage = MockTokenStorage();
      final interceptor = AuthInterceptor(
        tokenStorage: tokenStorage,
        refreshDio: Dio(),
        retryDio: Dio(),
        onSessionExpired: () {},
      );

      final options = RequestOptions(path: '/orders');
      final handler = RequestInterceptorHandler();

      await interceptor.onRequest(options, handler);

      // Verify token added
      expect(options.headers['Authorization'], 'Bearer initial_access_token');
    });

    test('does not add token for public auth paths', () async {
      final tokenStorage = MockTokenStorage();
      final interceptor = AuthInterceptor(
        tokenStorage: tokenStorage,
        refreshDio: Dio(),
        retryDio: Dio(),
        onSessionExpired: () {},
      );

      final options = RequestOptions(path: '/auth/login');
      final handler = RequestInterceptorHandler();

      await interceptor.onRequest(options, handler);

      expect(options.headers.containsKey('Authorization'), false);
    });
  });
}
