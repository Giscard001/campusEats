import 'package:campuseats/core/error/result.dart';
import 'package:campuseats/core/network/error_mapper.dart';
import 'package:campuseats/features/auth/domain/entities/app_user.dart';
import 'package:campuseats/features/subscriptions/data/datasources/subscriptions_remote_data_source.dart';
import 'package:campuseats/features/subscriptions/domain/repositories/subscription_repository.dart';

class SubscriptionRepositoryImpl implements SubscriptionRepository {
  SubscriptionRepositoryImpl(this._remote);

  final SubscriptionsRemoteDataSource _remote;

  @override
  Future<Result<AppUser>> findStudentByMatricule(String matricule) =>
      guardRequest(() => _remote.findStudentByMatricule(matricule));

  @override
  Future<Result<({AppUser user, DateTime newEnd})>> recordSubscription({
    String? matricule,
    String? identityQr,
    required int months,
  }) =>
      guardRequest(() => _remote.recordSubscription(
            matricule: matricule,
            identityQr: identityQr,
            months: months,
          ));

  @override
  Future<Result<({AppUser user, DateTime newEnd})>> correctSubscription({
    required String userId,
    required int monthsDelta,
    required String reason,
  }) =>
      guardRequest(() => _remote.correctSubscription(
            userId: userId,
            monthsDelta: monthsDelta,
            reason: reason,
          ));
}
