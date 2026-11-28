import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:campuseats/core/di/injection.dart';
import 'package:campuseats/core/theme/app_colors.dart';
import 'package:campuseats/core/theme/app_text_styles.dart';
import 'package:campuseats/core/utils/formatters.dart';
import 'package:campuseats/core/widgets/app_button.dart';
import 'package:campuseats/features/auth/domain/entities/app_user.dart';
import 'package:campuseats/features/subscriptions/domain/repositories/subscription_repository.dart';
import 'package:campuseats/features/subscriptions/presentation/cubit/register_subscription_cubit.dart';

class RegisterSubscriptionPage extends StatelessWidget {
  const RegisterSubscriptionPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) => RegisterSubscriptionCubit(sl<SubscriptionRepository>()),
      child: const _RegisterSubscriptionView(),
    );
  }
}

class _RegisterSubscriptionView extends StatefulWidget {
  const _RegisterSubscriptionView();

  @override
  State<_RegisterSubscriptionView> createState() =>
      _RegisterSubscriptionViewState();
}

class _RegisterSubscriptionViewState extends State<_RegisterSubscriptionView> {
  final _matriculeController = TextEditingController();

  @override
  void dispose() {
    _matriculeController.dispose();
    super.dispose();
  }

  Future<void> _openQrScanner(BuildContext context) async {
    final cubit = context.read<RegisterSubscriptionCubit>();
    final scannedCode = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.black,
      builder: (ctx) => const _IdentityQrScannerSheet(),
    );
    if (scannedCode != null && scannedCode.isNotEmpty && mounted) {
      cubit.searchStudent(rawInput: scannedCode);
    }
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<RegisterSubscriptionCubit, RegisterSubscriptionState>(
      listenWhen: (prev, curr) =>
          curr.failure != null && curr.failure != prev.failure,
      listener: (context, state) {
        if (state.failure != null) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(state.failure!.message),
              backgroundColor: AppColors.statusCancelled,
              behavior: SnackBarBehavior.floating,
            ),
          );
        }
      },
      builder: (context, state) {
        const pricePerMonth = 15000;
        final totalPrice = state.months * pricePerMonth;
        final cubit = context.read<RegisterSubscriptionCubit>();

        return Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(
            title: const Text('Guichet Abonnements'),
            actions: [
              if (state.step != RegisterSubStep.search)
                IconButton(
                  icon: const Icon(Icons.restart_alt_rounded),
                  tooltip: 'Nouvel abonnement',
                  onPressed: () {
                    _matriculeController.clear();
                    cubit.reset();
                  },
                ),
            ],
          ),
          body: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: switch (state.step) {
                RegisterSubStep.search => _buildStep0(context, state, cubit),
                RegisterSubStep.configure =>
                  _buildStep1(context, state, cubit, totalPrice),
                RegisterSubStep.receipt =>
                  _buildStep2(state, cubit, totalPrice),
              },
            ),
          ),
        );
      },
    );
  }

  Widget _buildStep0(
    BuildContext context,
    RegisterSubscriptionState state,
    RegisterSubscriptionCubit cubit,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text('Étape 1 : Identifier l\'étudiant', style: AppTextStyles.h2),
        const SizedBox(height: 6),
        const Text(
          'Entrez le matricule de l\'étudiant ou scannez son QR Code d\'identité au guichet.',
          style: AppTextStyles.bodyMedium,
        ),
        const SizedBox(height: 24),
        TextField(
          controller: _matriculeController,
          textCapitalization: TextCapitalization.characters,
          onSubmitted: (val) => cubit.searchStudent(rawInput: val),
          decoration: const InputDecoration(
            hintText: 'Ex: STU010 ou STU002',
            prefixIcon: Icon(Icons.badge_outlined),
          ),
        ),
        const SizedBox(height: 20),
        AppButton(
          text: 'Rechercher le dossier',
          isLoading: state.isLoading,
          icon: const Icon(Icons.search_rounded, size: 18),
          onPressed: () =>
              cubit.searchStudent(rawInput: _matriculeController.text),
        ),
        const SizedBox(height: 12),
        AppButton(
          text: 'Scanner la carte étudiante',
          variant: ButtonVariant.outline,
          icon: const Icon(Icons.qr_code_scanner_rounded, size: 18),
          onPressed: state.isLoading ? null : () => _openQrScanner(context),
        ),
      ],
    );
  }

  Widget _buildStep1(
    BuildContext context,
    RegisterSubscriptionState state,
    RegisterSubscriptionCubit cubit,
    int totalPrice,
  ) {
    final student = state.student!;
    final isScholar = student.eligibility == EligibilityType.scholarship;
    final hasActiveSub = student.isSubscribed &&
        student.subscriptionEnd != null &&
        student.subscriptionEnd!.isAfter(DateTime.now());

    final badgeColor = isScholar
        ? AppColors.statusServed
        : (hasActiveSub ? AppColors.primary : AppColors.statusCancelled);
    final badgeBg = isScholar
        ? AppColors.statusServedBg
        : (hasActiveSub
            ? AppColors.primaryContainer
            : AppColors.statusCancelledBg);
    final badgeLabel = isScholar
        ? 'Boursier'
        : (hasActiveSub
            ? 'Actif (${Fmt.shortDate(student.subscriptionEnd!)})'
            : (student.subscriptionEnd != null ? 'Expiré' : 'Non abonné'));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                CircleAvatar(
                  backgroundColor: AppColors.primaryContainer,
                  child: Text(
                    student.fullName.isNotEmpty
                        ? student.fullName[0].toUpperCase()
                        : '?',
                    style: const TextStyle(
                        fontWeight: FontWeight.bold, color: AppColors.primary),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(student.fullName, style: AppTextStyles.titleMedium),
                      const SizedBox(height: 2),
                      Text(
                        'Matricule : ${student.matricule}${student.className != null ? ' · ${student.className}' : ''}',
                        style: AppTextStyles.caption,
                      ),
                    ],
                  ),
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: badgeBg,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    badgeLabel,
                    style: TextStyle(
                        color: badgeColor,
                        fontSize: 11,
                        fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),
        if (isScholar) ...[
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.statusCancelledBg,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                  color: AppColors.statusCancelled.withValues(alpha: 0.4)),
            ),
            child: const Row(
              children: [
                Icon(Icons.info_outline_rounded,
                    color: AppColors.statusCancelled),
                SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Cet étudiant bénéficie déjà d\'une bourse. Il n\'a pas besoin d\'abonnement.',
                    style: AppTextStyles.bodyMedium,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          AppButton(
            text: 'Rechercher un autre étudiant',
            variant: ButtonVariant.outline,
            onPressed: () {
              _matriculeController.clear();
              cubit.reset();
            },
          ),
        ] else ...[
          const Text('Étape 2 : Durée & Paiement', style: AppTextStyles.h2),
          const SizedBox(height: 16),

          // Duration Stepper
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Durée de l\'abonnement',
                          style: AppTextStyles.titleMedium),
                      SizedBox(height: 4),
                      Text('15 000 FCFA / mois', style: AppTextStyles.caption),
                    ],
                  ),
                  Row(
                    children: [
                      IconButton(
                        icon: const Icon(Icons.remove_circle_outline_rounded),
                        onPressed: state.months > 1
                            ? () => cubit.setMonths(state.months - 1)
                            : null,
                      ),
                      Text(
                        '${state.months} mois',
                        style: AppTextStyles.titleMedium
                            .copyWith(fontWeight: FontWeight.bold),
                      ),
                      IconButton(
                        icon: const Icon(Icons.add_circle_outline_rounded),
                        onPressed: state.months < 10
                            ? () => cubit.setMonths(state.months + 1)
                            : null,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Payment Method Selector
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Mode de règlement',
                      style: AppTextStyles.titleMedium),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children:
                        ['Espèces', 'Orange Money', 'Moov Money'].map((method) {
                      final isSel = state.paymentMethod == method;
                      return ChoiceChip(
                        label: Text(method),
                        selected: isSel,
                        onSelected: (_) => cubit.setPaymentMethod(method),
                        selectedColor: AppColors.primaryContainer,
                        labelStyle: TextStyle(
                          color: isSel
                              ? AppColors.primaryDark
                              : AppColors.textPrimary,
                          fontWeight:
                              isSel ? FontWeight.bold : FontWeight.normal,
                        ),
                      );
                    }).toList(),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 20),

          // Total preview
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.primaryContainer.withValues(alpha: 0.5),
              borderRadius: BorderRadius.circular(12),
              border:
                  Border.all(color: AppColors.primary.withValues(alpha: 0.3)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text('Montant total à encaisser :',
                    style: AppTextStyles.titleSmall),
                Text(
                  '${Fmt.price(totalPrice)} FCFA',
                  style:
                      AppTextStyles.h2.copyWith(color: AppColors.primaryDark),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),

          AppButton(
            text: 'Encaisser et valider l\'abonnement',
            isLoading: state.isLoading,
            icon: const Icon(Icons.check_circle_outline_rounded, size: 18),
            onPressed: cubit.confirmSubscription,
          ),
        ],
      ],
    );
  }

  Widget _buildStep2(
    RegisterSubscriptionState state,
    RegisterSubscriptionCubit cubit,
    int totalPrice,
  ) {
    final student = state.student!;
    final newExpiry = state.newEnd ?? student.subscriptionEnd ?? DateTime.now();

    return Column(
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: const BoxDecoration(
            color: AppColors.statusServedBg,
            shape: BoxShape.circle,
          ),
          child: const Icon(Icons.check_circle_rounded,
              color: AppColors.statusServed, size: 56),
        ),
        const SizedBox(height: 20),
        const Text('Abonnement validé !', style: AppTextStyles.h1),
        const SizedBox(height: 6),
        Text('Le compte de ${student.fullName} a été activé.',
            style: AppTextStyles.bodyMedium),
        const SizedBox(height: 24),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                _ReceiptRow('Étudiant', student.fullName),
                const Divider(height: 18, color: AppColors.divider),
                _ReceiptRow('Matricule', student.matricule),
                const Divider(height: 18, color: AppColors.divider),
                _ReceiptRow('Durée', '${state.months} mois'),
                const Divider(height: 18, color: AppColors.divider),
                _ReceiptRow('Valable jusqu\'au', Fmt.fullDate(newExpiry)),
                const Divider(height: 18, color: AppColors.divider),
                _ReceiptRow('Mode de règlement', state.paymentMethod),
                const Divider(height: 18, color: AppColors.divider),
                _ReceiptRow('Total encaissé', '${Fmt.price(totalPrice)} FCFA',
                    isBold: true),
              ],
            ),
          ),
        ),
        const SizedBox(height: 28),
        AppButton(
          text: 'Enregistrer un autre abonnement',
          onPressed: () {
            _matriculeController.clear();
            cubit.reset();
          },
        ),
      ],
    );
  }
}

class _IdentityQrScannerSheet extends StatefulWidget {
  const _IdentityQrScannerSheet();

  @override
  State<_IdentityQrScannerSheet> createState() =>
      _IdentityQrScannerSheetState();
}

class _IdentityQrScannerSheetState extends State<_IdentityQrScannerSheet> {
  final MobileScannerController _controller = MobileScannerController(
    detectionSpeed: DetectionSpeed.normal,
    facing: CameraFacing.back,
  );
  bool _handled = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: MediaQuery.of(context).size.height * 0.65,
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            color: Colors.black,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Scanner le QR d\'identité étudiant',
                  style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                      fontSize: 15),
                ),
                IconButton(
                  icon: const Icon(Icons.close, color: Colors.white),
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ],
            ),
          ),
          Expanded(
            child: MobileScanner(
              controller: _controller,
              onDetect: (capture) {
                if (_handled) return;
                for (final barcode in capture.barcodes) {
                  final raw = barcode.rawValue;
                  if (raw != null && raw.isNotEmpty) {
                    _handled = true;
                    Navigator.of(context).pop(raw);
                    break;
                  }
                }
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _ReceiptRow extends StatelessWidget {
  const _ReceiptRow(this.label, this.value, {this.isBold = false});
  final String label;
  final String value;
  final bool isBold;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: AppTextStyles.bodySmall),
        Text(
          value,
          style: isBold
              ? AppTextStyles.titleMedium.copyWith(
                  color: AppColors.primaryDark, fontWeight: FontWeight.bold)
              : AppTextStyles.titleSmall,
        ),
      ],
    );
  }
}
