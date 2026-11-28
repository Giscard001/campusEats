import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:campuseats/core/theme/app_colors.dart';
import 'package:campuseats/core/theme/app_text_styles.dart';
import 'package:campuseats/core/utils/formatters.dart';
import 'package:campuseats/core/widgets/app_button.dart';
import 'package:campuseats/features/auth/domain/entities/app_user.dart';
import 'package:campuseats/features/auth/presentation/bloc/auth_bloc.dart';

/// Page de profil adaptée au rôle de l'utilisateur connecté.
/// - **Étudiant** : carte d'identité, badge éligibilité, statut restauration, QR.
/// - **Admin / Personnel** : carte d'identité avec badge rôle, sans infos boursier/abonnement.
class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<AuthBloc, AuthState>(
      builder: (context, state) {
        final user = state is Authenticated ? state.user : null;
        if (user == null) {
          return const Scaffold(
              body: Center(child: CircularProgressIndicator()));
        }

        return Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(title: const Text('Mon profil')),
          body: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                _IdentityCard(user: user),
                const SizedBox(height: 16),
                if (user.isStudent) ...[
                  _StudentSubscriptionCard(user: user),
                  const SizedBox(height: 24),
                ],
                if (!user.isStudent) ...[
                  _InfoCard(user: user),
                  const SizedBox(height: 24),
                ],
                _LogoutButton(),
              ],
            ),
          ),
        );
      },
    );
  }
}

/// Carte d'identité commune (avatar, nom, matricule, badge rôle).
class _IdentityCard extends StatelessWidget {
  const _IdentityCard({required this.user});
  final AppUser user;

  @override
  Widget build(BuildContext context) {
    final (badgeText, badgeBg, badgeFg) = _badgeForUser(user);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            CircleAvatar(
              radius: 36,
              backgroundColor: AppColors.primaryContainer,
              child: Text(
                user.firstName.isNotEmpty
                    ? user.firstName[0].toUpperCase()
                    : 'U',
                style: const TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.bold,
                  color: AppColors.primary,
                ),
              ),
            ),
            const SizedBox(height: 14),
            Text(user.fullName, style: AppTextStyles.h2),
            const SizedBox(height: 4),
            Text('Matricule : ${user.matricule}',
                style: AppTextStyles.bodyMedium),
            if (user.className != null) ...[
              const SizedBox(height: 2),
              Text(user.className!, style: AppTextStyles.caption),
            ],
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
              decoration: BoxDecoration(
                color: badgeBg,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Text(
                badgeText,
                style: AppTextStyles.caption.copyWith(
                  color: badgeFg,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Retourne (texte, bg, fg) du badge selon le rôle / éligibilité.
  (String, Color, Color) _badgeForUser(AppUser u) {
    if (!u.isStudent) {
      // Admin ou Personnel → badge rôle
      return (u.role.label, AppColors.primaryContainer, AppColors.primary);
    }
    // Étudiant → badge éligibilité
    return switch (u.eligibility) {
      EligibilityType.scholarship => (
          'Boursier de l\'État',
          AppColors.primaryContainer,
          AppColors.primary
        ),
      EligibilityType.subscribed => (
          'Abonné',
          AppColors.secondaryContainer,
          AppColors.secondaryDark
        ),
      EligibilityType.none => (
          'Non éligible (Sans abonnement)',
          AppColors.statusCancelledBg,
          AppColors.statusCancelled
        ),
    };
  }
}

/// Carte « Statut de restauration » visible uniquement par les étudiants.
class _StudentSubscriptionCard extends StatelessWidget {
  const _StudentSubscriptionCard({required this.user});
  final AppUser user;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Statut de restauration', style: AppTextStyles.h3),
            const SizedBox(height: 12),
            if (user.isScholarship) ...[
              const Row(
                children: [
                  Icon(Icons.check_circle_rounded,
                      color: AppColors.primary, size: 20),
                  SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Bourse d\'État active pour l\'année universitaire.',
                      style: AppTextStyles.bodyMedium,
                    ),
                  ),
                ],
              ),
            ] else if (user.isSubscribed && user.subscriptionEnd != null) ...[
              Row(
                children: [
                  const Icon(Icons.event_available_rounded,
                      color: AppColors.secondaryDark, size: 20),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Abonnement valide jusqu\'au ${Fmt.fullDate(user.subscriptionEnd!)}',
                      style: AppTextStyles.bodyMedium,
                    ),
                  ),
                ],
              ),
            ] else ...[
              const Row(
                children: [
                  Icon(Icons.warning_amber_rounded,
                      color: AppColors.statusCancelled, size: 20),
                  SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Aucun abonnement en cours. Rendez-vous au guichet cantine pour souscrire.',
                      style: AppTextStyles.bodyMedium,
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 16),
            AppButton(
              text: 'Mon QR Code d\'identité (Guichet)',
              variant: ButtonVariant.outline,
              icon: const Icon(Icons.qr_code_rounded, size: 18),
              onPressed: () => context.push('/student/identity-qr'),
            ),
          ],
        ),
      ),
    );
  }
}

/// Carte d'informations complémentaires pour Admin / Personnel.
class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.user});
  final AppUser user;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Informations du compte', style: AppTextStyles.h3),
            const SizedBox(height: 12),
            _infoRow(Icons.badge_outlined, 'Rôle', user.role.label),
            if (user.email != null)
              _infoRow(Icons.email_outlined, 'Email', user.email!),
            if (user.phone != null)
              _infoRow(Icons.phone_outlined, 'Téléphone', user.phone!),
            _infoRow(
              Icons.verified_user_outlined,
              'Statut',
              user.status.label,
            ),
          ],
        ),
      ),
    );
  }

  Widget _infoRow(IconData icon, String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        children: [
          Icon(icon, size: 20, color: AppColors.primary),
          const SizedBox(width: 10),
          Text('$label : ',
              style: AppTextStyles.bodyMedium
                  .copyWith(fontWeight: FontWeight.w600)),
          Expanded(child: Text(value, style: AppTextStyles.bodyMedium)),
        ],
      ),
    );
  }
}

/// Bouton de déconnexion commun à tous les rôles.
class _LogoutButton extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return AppButton(
      text: 'Se déconnecter',
      variant: ButtonVariant.text,
      icon: const Icon(Icons.logout_rounded,
          color: AppColors.statusCancelled, size: 18),
      onPressed: () {
        context.read<AuthBloc>().add(const LogoutRequested());
        context.go('/login');
      },
    );
  }
}
