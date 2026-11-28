import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:campuseats/core/di/injection.dart';
import 'package:campuseats/core/theme/app_colors.dart';
import 'package:campuseats/core/theme/app_text_styles.dart';
import 'package:campuseats/core/widgets/app_button.dart';
import 'package:campuseats/core/widgets/empty_view.dart';
import 'package:campuseats/core/widgets/error_view.dart';
import 'package:campuseats/features/admin_dishes_menus/domain/entities/menu_item_input.dart';
import 'package:campuseats/features/admin_dishes_menus/domain/repositories/dishes_repository.dart';
import 'package:campuseats/features/menu/domain/entities/menu.dart';
import 'package:campuseats/features/menu/domain/repositories/menu_repository.dart';

class MenuPlannerPage extends StatefulWidget {
  const MenuPlannerPage({super.key});

  @override
  State<MenuPlannerPage> createState() => _MenuPlannerPageState();
}

class _MenuPlannerPageState extends State<MenuPlannerPage> {
  DateTime _selectedDate = DateTime.now();
  bool _isLoading = true;
  bool _isSaving = false;
  bool _isPublished = true;
  String? _error;

  List<Dish> _catalogue = const [];
  final Map<String, int> _selectedPortions = {};

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });

    final dishesRes = await sl<DishesRepository>().list();
    if (!mounted) return;

    await dishesRes.when(
      success: (dishes) async {
        _catalogue = dishes;
        await _loadMenuForDate(_selectedDate);
      },
      failure: (f) {
        setState(() {
          _error = f.message;
          _isLoading = false;
        });
      },
    );
  }

  Future<void> _loadMenuForDate(DateTime date) async {
    setState(() => _isLoading = true);
    _selectedPortions.clear();

    final menuRes = await sl<MenuRepository>().getMenu(date);
    if (!mounted) return;

    menuRes.when(
      success: (menu) {
        _isPublished = menu.published;
        for (final item in menu.dishes) {
          _selectedPortions[item.id] = item.portions > 0 ? item.portions : 50;
        }
        setState(() => _isLoading = false);
      },
      failure: (_) {
        // Pas encore de menu pour cette date
        _isPublished = true;
        setState(() => _isLoading = false);
      },
    );
  }

  Future<void> _savePlan() async {
    final items = _selectedPortions.entries
        .where((e) => e.value > 0)
        .map((e) => MenuItemInput(dishId: e.key, portions: e.value))
        .toList();

    if (items.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Sélectionnez au moins un plat pour ce menu.'),
          backgroundColor: AppColors.statusCancelled,
        ),
      );
      return;
    }

    setState(() => _isSaving = true);
    final res = await sl<MenuPlannerRepository>().saveMenu(
      date: _selectedDate,
      items: items,
      published: _isPublished,
    );

    if (!mounted) return;
    setState(() => _isSaving = false);
    res.when(
      success: (_) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Menu enregistré avec succès !')),
        );
      },
      failure: (f) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(f.message),
            backgroundColor: AppColors.statusCancelled,
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Planificateur de menu'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: 'Actualiser',
            onPressed: _loadData,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : (_error != null
              ? ErrorView(message: _error!, onRetry: _loadData)
              : (_catalogue.isEmpty
                  ? const EmptyView(
                      title: 'Aucun plat au catalogue',
                      message:
                          'Ajoutez d\'abord des plats dans le catalogue avant de planifier un menu.',
                      icon: Icons.restaurant_menu_rounded,
                    )
                  : SingleChildScrollView(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          // Date Selector Row
                          Card(
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      const Text('Date de programmation',
                                          style: AppTextStyles.titleMedium),
                                      const SizedBox(height: 4),
                                      Text(
                                        DateFormat('EEEE d MMMM yyyy', 'fr_FR')
                                            .format(_selectedDate),
                                        style:
                                            AppTextStyles.bodyMedium.copyWith(
                                          color: AppColors.primary,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ],
                                  ),
                                  IconButton(
                                    icon: const Icon(
                                        Icons.calendar_today_rounded,
                                        color: AppColors.primary),
                                    onPressed: () async {
                                      final picked = await showDatePicker(
                                        context: context,
                                        initialDate: _selectedDate,
                                        firstDate: DateTime.now()
                                            .subtract(const Duration(days: 7)),
                                        lastDate: DateTime.now()
                                            .add(const Duration(days: 30)),
                                      );
                                      if (picked != null) {
                                        setState(() => _selectedDate = picked);
                                        await _loadMenuForDate(picked);
                                      }
                                    },
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),

                          // Published switch
                          Card(
                            child: SwitchListTile(
                              title: const Text('Publier ce menu aux étudiants',
                                  style: AppTextStyles.titleMedium),
                              subtitle: const Text(
                                  'Si désactivé, le menu reste en brouillon invisible.'),
                              value: _isPublished,
                              activeThumbColor: AppColors.primary,
                              onChanged: (v) =>
                                  setState(() => _isPublished = v),
                            ),
                          ),
                          const SizedBox(height: 24),

                          const Text('Plats proposés ce jour',
                              style: AppTextStyles.h2),
                          const SizedBox(height: 12),

                          ..._catalogue.map((dish) {
                            final isSelected =
                                _selectedPortions.containsKey(dish.id);
                            final portions = _selectedPortions[dish.id] ?? 80;

                            return Card(
                              margin: const EdgeInsets.only(bottom: 12),
                              child: Padding(
                                padding: const EdgeInsets.all(12),
                                child: Column(
                                  children: [
                                    CheckboxListTile(
                                      contentPadding: EdgeInsets.zero,
                                      value: isSelected,
                                      activeColor: AppColors.primary,
                                      title: Text(dish.name,
                                          style: AppTextStyles.titleSmall),
                                      subtitle: dish.description.isNotEmpty
                                          ? Text(
                                              dish.description,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: AppTextStyles.caption,
                                            )
                                          : null,
                                      onChanged: (checked) {
                                        setState(() {
                                          if (checked == true) {
                                            _selectedPortions[dish.id] = 80;
                                          } else {
                                            _selectedPortions.remove(dish.id);
                                          }
                                        });
                                      },
                                    ),
                                    if (isSelected)
                                      Padding(
                                        padding: const EdgeInsets.only(
                                            left: 12, right: 4, bottom: 4),
                                        child: Row(
                                          mainAxisAlignment:
                                              MainAxisAlignment.spaceBetween,
                                          children: [
                                            Text('Portions prévues : $portions',
                                                style: AppTextStyles.caption),
                                            Row(
                                              children: [
                                                IconButton(
                                                  icon: const Icon(Icons
                                                      .remove_circle_outline_rounded),
                                                  onPressed: portions > 10
                                                      ? () => setState(() =>
                                                          _selectedPortions[
                                                                  dish.id] =
                                                              portions - 10)
                                                      : null,
                                                ),
                                                Text('$portions',
                                                    style: const TextStyle(
                                                        fontWeight:
                                                            FontWeight.bold)),
                                                IconButton(
                                                  icon: const Icon(Icons
                                                      .add_circle_outline_rounded),
                                                  onPressed: () => setState(
                                                      () => _selectedPortions[
                                                              dish.id] =
                                                          portions + 10),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                            );
                          }),
                          const SizedBox(height: 24),

                          AppButton(
                            text: _isPublished
                                ? 'Enregistrer et publier le menu'
                                : 'Enregistrer en brouillon',
                            isLoading: _isSaving,
                            icon: const Icon(Icons.save_rounded, size: 18),
                            onPressed: _savePlan,
                          ),
                        ],
                      ),
                    ))),
    );
  }
}
