import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:campuseats/core/error/failure.dart';
import 'package:campuseats/features/auth/domain/entities/app_user.dart';
import 'package:campuseats/features/subscriptions/domain/repositories/subscription_repository.dart';

enum RegisterSubStep { search, configure, receipt }

class RegisterSubscriptionState extends Equatable {
  const RegisterSubscriptionState({
    this.step = RegisterSubStep.search,
    this.isLoading = false,
    this.student,
    this.scannedIdentityQr,
    this.months = 1,
    this.paymentMethod = 'Espèces',
    this.newEnd,
    this.failure,
  });

  final RegisterSubStep step;
  final bool isLoading;
  final AppUser? student;
  final String? scannedIdentityQr;
  final int months;
  final String paymentMethod;
  final DateTime? newEnd;
  final Failure? failure;

  RegisterSubscriptionState copyWith({
    RegisterSubStep? step,
    bool? isLoading,
    AppUser? student,
    String? scannedIdentityQr,
    bool clearScannedQr = false,
    int? months,
    String? paymentMethod,
    DateTime? newEnd,
    Failure? failure,
    bool clearFailure = false,
  }) {
    return RegisterSubscriptionState(
      step: step ?? this.step,
      isLoading: isLoading ?? this.isLoading,
      student: student ?? this.student,
      scannedIdentityQr:
          clearScannedQr ? null : (scannedIdentityQr ?? this.scannedIdentityQr),
      months: months ?? this.months,
      paymentMethod: paymentMethod ?? this.paymentMethod,
      newEnd: newEnd ?? this.newEnd,
      failure: clearFailure ? null : (failure ?? this.failure),
    );
  }

  @override
  List<Object?> get props => [
        step,
        isLoading,
        student,
        scannedIdentityQr,
        months,
        paymentMethod,
        newEnd,
        failure,
      ];
}

class RegisterSubscriptionCubit extends Cubit<RegisterSubscriptionState> {
  RegisterSubscriptionCubit(this._repository)
      : super(const RegisterSubscriptionState());

  final SubscriptionRepository _repository;

  /// Recherche un élève par matricule ou par QR d'identité scanné (`CE_ID:<id>:<matricule>:<sig>`).
  Future<void> searchStudent({required String rawInput}) async {
    final trimmed = rawInput.trim();
    if (trimmed.isEmpty) return;

    String matricule = trimmed;
    String? identityQr;

    if (trimmed.startsWith('CE_ID:')) {
      final parts = trimmed.split(':');
      if (parts.length == 4) {
        matricule = parts[2];
        identityQr = trimmed;
      }
    } else if (trimmed.startsWith('CAMPUS-USER-')) {
      matricule = trimmed.substring('CAMPUS-USER-'.length);
    }

    emit(state.copyWith(isLoading: true, clearFailure: true));
    final result = await _repository.findStudentByMatricule(matricule);
    result.when(
      success: (user) => emit(state.copyWith(
        isLoading: false,
        student: user,
        scannedIdentityQr: identityQr,
        clearScannedQr: identityQr == null,
        step: RegisterSubStep.configure,
      )),
      failure: (f) => emit(state.copyWith(isLoading: false, failure: f)),
    );
  }

  void setMonths(int months) {
    if (months < 1 || months > 10) return;
    emit(state.copyWith(months: months));
  }

  void setPaymentMethod(String method) {
    emit(state.copyWith(paymentMethod: method));
  }

  Future<void> confirmSubscription() async {
    final student = state.student;
    if (student == null) return;

    emit(state.copyWith(isLoading: true, clearFailure: true));
    final result = await _repository.recordSubscription(
      matricule: student.matricule,
      identityQr: state.scannedIdentityQr,
      months: state.months,
    );

    result.when(
      success: (data) => emit(state.copyWith(
        isLoading: false,
        student: data.user,
        newEnd: data.newEnd,
        step: RegisterSubStep.receipt,
      )),
      failure: (f) => emit(state.copyWith(isLoading: false, failure: f)),
    );
  }

  void reset() {
    emit(const RegisterSubscriptionState());
  }
}
