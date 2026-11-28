import 'package:dio/dio.dart';
import 'package:campuseats/core/error/failure.dart';
import 'package:campuseats/core/network/json_helpers.dart';
import 'package:campuseats/features/auth/data/models/user_model.dart';
import 'package:campuseats/features/auth/domain/entities/app_user.dart';

abstract interface class SubscriptionsRemoteDataSource {
  Future<AppUser> findStudentByMatricule(String matricule);

  Future<({AppUser user, DateTime newEnd})> recordSubscription({
    String? matricule,
    String? identityQr,
    required int months,
  });

  Future<({AppUser user, DateTime newEnd})> correctSubscription({
    required String userId,
    required int monthsDelta,
    required String reason,
  });
}

class SubscriptionsRemoteDataSourceImpl
    implements SubscriptionsRemoteDataSource {
  SubscriptionsRemoteDataSourceImpl(this._dio);

  final Dio _dio;

  @override
  Future<AppUser> findStudentByMatricule(String matricule) async {
    final clean = Uri.encodeComponent(matricule.trim().toUpperCase());
    final response = await _dio.requestMap('GET', '/users/by-matricule/$clean');
    return UserModel.fromJson(response);
  }

  @override
  Future<({AppUser user, DateTime newEnd})> recordSubscription({
    String? matricule,
    String? identityQr,
    required int months,
  }) async {
    final response = await _dio.requestMap(
      'POST',
      '/subscriptions',
      data: {
        if (matricule != null && matricule.isNotEmpty)
          'matricule': matricule.trim().toUpperCase(),
        if (identityQr != null && identityQr.isNotEmpty)
          'identityQr': identityQr,
        'months': months,
      },
    );
    final user = UserModel.fromJson(asJsonMap(response['user']));
    final newEnd = DateTime.parse(jsonString(response, 'newEnd'));
    return (user: user, newEnd: newEnd);
  }

  @override
  Future<({AppUser user, DateTime newEnd})> correctSubscription({
    required String userId,
    required int monthsDelta,
    required String reason,
  }) async {
    final response = await _dio.requestMap(
      'POST',
      '/subscriptions/correct',
      data: {
        'userId': userId,
        'monthsDelta': monthsDelta,
        'reason': reason,
      },
    );
    final user = UserModel.fromJson(asJsonMap(response['user']));
    final newEnd = DateTime.parse(jsonString(response, 'newEnd'));
    return (user: user, newEnd: newEnd);
  }
}

class FakeSubscriptionsDataSource implements SubscriptionsRemoteDataSource {
  final Map<String, AppUser> _students = {
    'STU002': AppUser(
      id: 'usr_stu_2',
      firstName: 'Aminata',
      lastName: 'Ouedraogo',
      matricule: 'STU002',
      role: UserRole.student,
      status: AccountStatus.active,
      eligibility: EligibilityType.subscribed,
      className: 'Master 1 Gestion',
      subscriptionEnd: DateTime.now().add(const Duration(days: 25)),
    ),
    'STU003': AppUser(
      id: 'usr_stu_3',
      firstName: 'Moussa',
      lastName: 'Kabore',
      matricule: 'STU003',
      role: UserRole.student,
      status: AccountStatus.active,
      eligibility: EligibilityType.none,
      className: 'Licence 1 Droit',
      subscriptionEnd: DateTime.now().subtract(const Duration(days: 5)),
    ),
  };

  @override
  Future<AppUser> findStudentByMatricule(String matricule) async {
    await Future.delayed(const Duration(milliseconds: 250));
    final key = matricule.trim().toUpperCase();
    final found = _students[key];
    if (found == null) {
      throw const NotFoundFailure('Élève introuvable.');
    }
    return found;
  }

  @override
  Future<({AppUser user, DateTime newEnd})> recordSubscription({
    String? matricule,
    String? identityQr,
    required int months,
  }) async {
    await Future.delayed(const Duration(milliseconds: 300));
    final key = (matricule ?? 'STU002').trim().toUpperCase();
    final existing = _students[key] ??
        AppUser(
          id: 'usr_$key',
          firstName: 'Étudiant',
          lastName: key,
          matricule: key,
          role: UserRole.student,
          status: AccountStatus.active,
          eligibility: EligibilityType.none,
        );
    final now = DateTime.now();
    final base = existing.subscriptionEnd != null &&
            existing.subscriptionEnd!.isAfter(now)
        ? existing.subscriptionEnd!
        : now;
    final newEnd = DateTime(base.year, base.month + months, base.day);
    final updated = AppUser(
      id: existing.id,
      firstName: existing.firstName,
      lastName: existing.lastName,
      matricule: existing.matricule,
      role: existing.role,
      status: existing.status,
      eligibility: EligibilityType.subscribed,
      className: existing.className,
      subscriptionEnd: newEnd,
    );
    _students[key] = updated;
    return (user: updated, newEnd: newEnd);
  }

  @override
  Future<({AppUser user, DateTime newEnd})> correctSubscription({
    required String userId,
    required int monthsDelta,
    required String reason,
  }) async {
    throw const ServerFailure('Non supporté en mode mock.');
  }
}
