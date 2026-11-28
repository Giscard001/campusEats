import 'package:flutter/material.dart';
import 'package:campuseats/core/di/injection.dart';
import 'package:campuseats/core/services/connectivity_service.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

class OfflineBanner extends StatelessWidget {
  const OfflineBanner({
    super.key,
    this.message = 'Hors ligne — données en cache affichées.',
  });

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      color: AppColors.statusPendingBg,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(
            Icons.cloud_off_rounded,
            size: 16,
            color: AppColors.statusPending,
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              message,
              style: AppTextStyles.caption.copyWith(
                color: AppColors.statusPending,
                fontWeight: FontWeight.w600,
              ),
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );
  }
}

/// Enveloppe qui écoute [ConnectivityService] et affiche [OfflineBanner] en cas de coupure réseau.
class ConnectivityBannerWrapper extends StatefulWidget {
  const ConnectivityBannerWrapper({super.key, required this.child});

  final Widget child;

  @override
  State<ConnectivityBannerWrapper> createState() =>
      _ConnectivityBannerWrapperState();
}

class _ConnectivityBannerWrapperState extends State<ConnectivityBannerWrapper> {
  late final ConnectivityService _connectivity = sl<ConnectivityService>();
  bool _isOnline = true;

  @override
  void initState() {
    super.initState();
    _connectivity.isOnline().then((online) {
      if (mounted && online != _isOnline) {
        setState(() => _isOnline = online);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<bool>(
      stream: _connectivity.onlineStream,
      initialData: _isOnline,
      builder: (context, snapshot) {
        final online = snapshot.data ?? _isOnline;
        return Column(
          children: [
            if (!online)
              const SafeArea(
                bottom: false,
                child: OfflineBanner(),
              ),
            Expanded(child: widget.child),
          ],
        );
      },
    );
  }
}
