import 'package:campuseats/core/error/result.dart';
import 'package:campuseats/features/auth/domain/entities/app_user.dart';

abstract interface class SubscriptionRepository {
  Future<Result<AppUser>> findStudentByMatricule(String matricule);

  Future<Result<({AppUser user, DateTime newEnd})>> recordSubscription({
    String? matricule,
    String? identityQr,
    required int months,
  });

  Future<Result<({AppUser user, DateTime newEnd})>> correctSubscription({
    required String userId,
    required int monthsDelta,
    required String reason,
  });
}
