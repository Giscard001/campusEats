import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:campuseats/app.dart';
import 'package:campuseats/core/config/app_config.dart';
import 'package:campuseats/core/di/injection.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  try {
    await initializeDateFormatting('fr_FR');
    final config = AppConfig.fromEnvironment();
    await initDependencies(config: config);
    runApp(const AppRoot());
  } catch (error) {
    runApp(_StartupErrorApp(message: error.toString()));
  }
}

class _StartupErrorApp extends StatelessWidget {
  const _StartupErrorApp({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      home: Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.error_outline_rounded,
                      color: Colors.red, size: 56),
                  const SizedBox(height: 16),
                  const Text(
                    'Erreur de démarrage CampusEats',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    message,
                    style: const TextStyle(fontSize: 14, color: Colors.black87),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),
                  const SelectableText(
                    'Exemple :\nflutter run --dart-define=USE_MOCKS=false --dart-define=API_BASE_URL=http://10.0.2.2:3000',
                    style: TextStyle(
                        fontSize: 12,
                        fontFamily: 'monospace',
                        color: Colors.black54),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
