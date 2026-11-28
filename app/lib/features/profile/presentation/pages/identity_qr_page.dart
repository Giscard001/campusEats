import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:campuseats/core/di/injection.dart';
import 'package:campuseats/core/theme/app_colors.dart';
import 'package:campuseats/core/theme/app_text_styles.dart';
import 'package:campuseats/core/widgets/error_view.dart';
import 'package:campuseats/core/widgets/qr_card.dart';
import 'package:campuseats/features/auth/domain/repositories/auth_repository.dart';
import 'package:campuseats/features/auth/presentation/bloc/auth_bloc.dart';

class IdentityQrPage extends StatefulWidget {
  const IdentityQrPage({super.key});

  @override
  State<IdentityQrPage> createState() => _IdentityQrPageState();
}

class _IdentityQrPageState extends State<IdentityQrPage> {
  String? _qrData;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadIdentityQr();
  }

  Future<void> _loadIdentityQr() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final result = await sl<AuthRepository>().getIdentityQr();
    if (!mounted) return;
    result.when(
      success: (qr) => setState(() {
        _qrData = qr;
        _loading = false;
      }),
      failure: (f) => setState(() {
        _error = f.message;
        _loading = false;
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final authState = context.watch<AuthBloc>().state;
    final user = authState is Authenticated ? authState.user : null;

    if (user == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('QR Code d\'identité'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: 'Actualiser',
            onPressed: _loadIdentityQr,
          ),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : (_error != null || _qrData == null)
                ? ErrorView(
                    message:
                        _error ?? 'Impossible de charger votre QR d\'identité.',
                    onRetry: _loadIdentityQr,
                  )
                : Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      children: [
                        QrCard(
                          qrData: _qrData!,
                          matricule: user.matricule,
                          title: user.fullName,
                          subtitle: 'Carte d\'identité étudiante permanente',
                        ),
                        const SizedBox(height: 20),
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: const Row(
                            children: [
                              Icon(Icons.info_outline_rounded,
                                  color: AppColors.primary, size: 20),
                              SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  'Présentez ce QR Code au personnel de la cantine pour renouveler votre abonnement ou régulariser votre compte.',
                                  style: AppTextStyles.bodySmall,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
      ),
    );
  }
}
