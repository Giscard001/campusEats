import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:campuseats/core/di/injection.dart';
import 'package:campuseats/core/router/app_router.dart';
import 'package:campuseats/core/services/push_service.dart';
import 'package:campuseats/core/theme/app_colors.dart';
import 'package:campuseats/core/theme/app_theme.dart';
import 'package:campuseats/features/auth/presentation/bloc/auth_bloc.dart';

class AppRoot extends StatefulWidget {
  const AppRoot({super.key});

  @override
  State<AppRoot> createState() => _AppRootState();
}

class _AppRootState extends State<AppRoot> {
  late final AuthBloc _authBloc;
  late final GoRouter _router;

  @override
  void initState() {
    super.initState();
    _authBloc = sl<AuthBloc>();
    _router = createRouter(_authBloc);

    unawaited(
      sl<PushService>().initialize(
        onNavigate: (route) => _router.go(route),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider<AuthBloc>.value(value: _authBloc),
      ],
      child: BlocListener<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state is Authenticated) {
            unawaited(sl<PushService>().registerDeviceToken());
          } else if (state is Unauthenticated) {
            unawaited(sl<PushService>().unregisterDeviceToken());
            final msg = state.message;
            if (msg != null && msg.isNotEmpty) {
              sl<GlobalKey<ScaffoldMessengerState>>()
                  .currentState
                  ?.showSnackBar(
                    SnackBar(
                      content: Text(msg),
                      backgroundColor: AppColors.statusCancelled,
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
            }
          }
        },
        child: MaterialApp.router(
          title: 'CampusEats',
          debugShowCheckedModeBanner: false,
          scaffoldMessengerKey: sl<GlobalKey<ScaffoldMessengerState>>(),
          theme: AppTheme.lightTheme,
          locale: const Locale('fr', 'FR'),
          supportedLocales: const [Locale('fr', 'FR')],
          localizationsDelegates: const [
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          routerConfig: _router,
        ),
      ),
    );
  }
}
