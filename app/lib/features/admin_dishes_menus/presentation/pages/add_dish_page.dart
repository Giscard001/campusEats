import 'dart:io';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:campuseats/core/di/injection.dart';
import 'package:campuseats/core/theme/app_colors.dart';
import 'package:campuseats/core/theme/app_text_styles.dart';
import 'package:campuseats/core/widgets/app_button.dart';
import 'package:campuseats/features/admin_dishes_menus/domain/repositories/dishes_repository.dart';
import 'package:campuseats/features/menu/domain/entities/menu.dart';

class AddDishPage extends StatefulWidget {
  const AddDishPage({super.key});

  @override
  State<AddDishPage> createState() => _AddDishPageState();
}

class _AddDishPageState extends State<AddDishPage> {
  final _nameController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _picker = ImagePicker();
  String? _photoPath;
  bool _isSaving = false;
  String? _errorMessage;

  @override
  void dispose() {
    _nameController.dispose();
    _descriptionController.dispose();
    super.dispose();
  }

  Future<void> _pickPhoto(ImageSource source) async {
    try {
      final picked = await _picker.pickImage(
        source: source,
        maxWidth: 1200,
        imageQuality: 85,
      );
      if (picked != null && mounted) {
        setState(() => _photoPath = picked.path);
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Impossible de sélectionner une photo : $e')),
      );
    }
  }

  void _showPhotoOptions() {
    showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.photo_library_rounded,
                  color: AppColors.primary),
              title: const Text('Choisir depuis la galerie'),
              onTap: () {
                Navigator.of(ctx).pop();
                _pickPhoto(ImageSource.gallery);
              },
            ),
            ListTile(
              leading: const Icon(Icons.camera_alt_rounded,
                  color: AppColors.primary),
              title: const Text('Prendre une photo'),
              onTap: () {
                Navigator.of(ctx).pop();
                _pickPhoto(ImageSource.camera);
              },
            ),
            if (_photoPath != null)
              ListTile(
                leading: const Icon(Icons.delete_outline_rounded,
                    color: AppColors.statusCancelled),
                title: const Text('Retirer la photo',
                    style: TextStyle(color: AppColors.statusCancelled)),
                onTap: () {
                  Navigator.of(ctx).pop();
                  setState(() => _photoPath = null);
                },
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _submit() async {
    final name = _nameController.text.trim();
    final desc = _descriptionController.text.trim();

    if (name.isEmpty || desc.isEmpty) {
      setState(() => _errorMessage =
          'Veuillez renseigner le nom et la description du plat.');
      return;
    }

    setState(() {
      _isSaving = true;
      _errorMessage = null;
    });

    final res = await sl<DishesRepository>().save(
      input: DishInput(name: name, description: desc, photoPath: _photoPath),
    );

    if (!mounted) return;
    res.when(
      success: (_) {
        context.pop();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text('Plat ajouté au catalogue avec succès !')),
        );
      },
      failure: (f) => setState(() {
        _isSaving = false;
        _errorMessage = f.message;
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Ajouter un plat'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Informations sur la recette', style: AppTextStyles.h2),
            const SizedBox(height: 6),
            const Text(
              'Ce plat sera disponible dans le planificateur de menu.',
              style: AppTextStyles.bodyMedium,
            ),
            const SizedBox(height: 24),

            Text('Nom du plat *',
                style:
                    AppTextStyles.label.copyWith(color: AppColors.textPrimary)),
            const SizedBox(height: 8),
            TextField(
              controller: _nameController,
              decoration: const InputDecoration(
                hintText: 'Ex: Riz gras au bœuf & légumes locaux',
                prefixIcon: Icon(Icons.lunch_dining_rounded),
              ),
            ),
            const SizedBox(height: 18),

            Text('Description & Ingrédients *',
                style:
                    AppTextStyles.label.copyWith(color: AppColors.textPrimary)),
            const SizedBox(height: 8),
            TextField(
              controller: _descriptionController,
              maxLines: 4,
              decoration: const InputDecoration(
                hintText:
                    'Détaillez les ingrédients, accompagnements et allergènes éventuels...',
              ),
            ),
            const SizedBox(height: 24),

            // Photo picker
            InkWell(
              onTap: _showPhotoOptions,
              borderRadius: BorderRadius.circular(16),
              child: Container(
                padding: _photoPath == null
                    ? const EdgeInsets.all(24)
                    : const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                      color: AppColors.border, style: BorderStyle.solid),
                ),
                child: _photoPath == null
                    ? const Column(
                        children: [
                          Icon(Icons.add_a_photo_outlined,
                              size: 40, color: AppColors.primary),
                          SizedBox(height: 10),
                          Text('Photo du plat (facultatif)',
                              style: AppTextStyles.titleMedium),
                          SizedBox(height: 4),
                          Text(
                              'Appuyez pour choisir ou prendre une photo (JPG/PNG)',
                              style: AppTextStyles.caption),
                        ],
                      )
                    : Column(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(12),
                            child: Image.file(
                              File(_photoPath!),
                              height: 180,
                              width: double.infinity,
                              fit: BoxFit.cover,
                            ),
                          ),
                          const SizedBox(height: 10),
                          const Text(
                            'Appuyez pour modifier ou retirer la photo',
                            style: AppTextStyles.caption,
                          ),
                        ],
                      ),
              ),
            ),
            if (_errorMessage != null) ...[
              const SizedBox(height: 16),
              Text(_errorMessage!,
                  style: const TextStyle(
                      color: AppColors.statusCancelled, fontSize: 13)),
            ],
            const SizedBox(height: 32),

            AppButton(
              text: 'Enregistrer le plat',
              isLoading: _isSaving,
              icon: const Icon(Icons.check_circle_rounded, size: 18),
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}
