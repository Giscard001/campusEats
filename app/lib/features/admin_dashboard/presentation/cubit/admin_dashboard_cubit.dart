import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:campuseats/features/admin_scholarships/domain/repositories/scholarships_repository.dart';
import 'package:campuseats/features/admin_stats/domain/repositories/stats_repository.dart';
import 'package:campuseats/features/staff_orders/domain/repositories/staff_orders_repository.dart';

class AdminDashboardState extends Equatable {
  const AdminDashboardState({
    this.isLoading = false,
    this.servedMeals = 0,
    this.totalMeals = 0,
    this.pendingCount = 0,
    this.scholarshipCount = 0,
    this.subscribedCount = 0,
  });

  final bool isLoading;
  final int servedMeals;
  final int totalMeals;
  final int pendingCount;
  final int scholarshipCount;
  final int subscribedCount;

  AdminDashboardState copyWith({
    bool? isLoading,
    int? servedMeals,
    int? totalMeals,
    int? pendingCount,
    int? scholarshipCount,
    int? subscribedCount,
  }) {
    return AdminDashboardState(
      isLoading: isLoading ?? this.isLoading,
      servedMeals: servedMeals ?? this.servedMeals,
      totalMeals: totalMeals ?? this.totalMeals,
      pendingCount: pendingCount ?? this.pendingCount,
      scholarshipCount: scholarshipCount ?? this.scholarshipCount,
      subscribedCount: subscribedCount ?? this.subscribedCount,
    );
  }

  @override
  List<Object?> get props => [
        isLoading,
        servedMeals,
        totalMeals,
        pendingCount,
        scholarshipCount,
        subscribedCount,
      ];
}

class AdminDashboardCubit extends Cubit<AdminDashboardState> {
  AdminDashboardCubit({
    required StaffOrdersRepository staffOrdersRepository,
    required PendingAccountsRepository pendingAccountsRepository,
    required StatsRepository statsRepository,
  })  : _staffOrdersRepo = staffOrdersRepository,
        _pendingRepo = pendingAccountsRepository,
        _statsRepo = statsRepository,
        super(const AdminDashboardState());

  final StaffOrdersRepository _staffOrdersRepo;
  final PendingAccountsRepository _pendingRepo;
  final StatsRepository _statsRepo;

  Future<void> load() async {
    emit(state.copyWith(isLoading: true));
    final now = DateTime.now();
    final from = now.subtract(const Duration(days: 30));

    final summaryFuture = _staffOrdersRepo.getSummary(now);
    final pendingFuture = _pendingRepo.pending();
    final statsFuture = _statsRepo.stats(from: from, to: now);

    final summaryRes = await summaryFuture;
    final pendingRes = await pendingFuture;
    final statsRes = await statsFuture;

    int served = state.servedMeals;
    int total = state.totalMeals;
    summaryRes.when(
      success: (s) {
        served = s.served;
        total = s.total;
      },
      failure: (_) {},
    );

    int pending = state.pendingCount;
    pendingRes.when(
      success: (list) => pending = list.length,
      failure: (_) {},
    );

    int scholars = state.scholarshipCount;
    int subscribed = state.subscribedCount;
    statsRes.when(
      success: (report) {
        scholars = report.scholarshipCount;
        subscribed = report.subscribedCount;
      },
      failure: (_) {},
    );

    emit(AdminDashboardState(
      isLoading: false,
      servedMeals: served,
      totalMeals: total,
      pendingCount: pending,
      scholarshipCount: scholars,
      subscribedCount: subscribed,
    ));
  }
}
