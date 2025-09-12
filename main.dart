import 'package:flutter/material.dart';
import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final database = await initDatabase();
  runApp(MyApp(database: database));
}

// تهيئة قاعدة البيانات
Future<Database> initDatabase() async {
  final dbPath = await getDatabasesPath();
  return openDatabase(
    join(dbPath, 'bnpl.db'),
    onCreate: (db, version) async {
      await db.execute(
          'CREATE TABLE products(id INTEGER PRIMARY KEY, name TEXT, price REAL)');
      await db.execute(
          'CREATE TABLE cart(id INTEGER PRIMARY KEY, productId INTEGER, quantity INTEGER)');
      // إضافة منتجات وهمية
      await db.insert('products', {'id': 1, 'name': 'هاتف سامسونج', 'price': 200});
      await db.insert('products', {'id': 2, 'name': 'لابتوب ديل', 'price': 500});
      await db.insert('products', {'id': 3, 'name': 'سماعات بلوتوث', 'price': 50});
    },
    version: 1,
  );
}

class MyApp extends StatelessWidget {
  final Database database;
  const MyApp({super.key, required this.database});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'BNPL Yemen',
      theme: ThemeData(primarySwatch: Colors.teal),
      home: LoginPage(database: database),
    );
  }
}

// شاشة تسجيل الدخول
class LoginPage extends StatefulWidget {
  final Database database;
  const LoginPage({super.key, required this.database});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _phoneController = TextEditingController();
  final _passwordController = TextEditingController();

  void _login() {
    if (_phoneController.text.isNotEmpty && _passwordController.text.isNotEmpty) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
            builder: (_) => ProductListPage(database: widget.database)),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text("أدخل رقم الهاتف وكلمة المرور")),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text('تسجيل الدخول', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
            const SizedBox(height: 20),
            TextField(controller: _phoneController, decoration: const InputDecoration(labelText: 'رقم الهاتف')),
            TextField(controller: _passwordController, obscureText: true, decoration: const InputDecoration(labelText: 'كلمة المرور')),
            const SizedBox(height: 20),
            ElevatedButton(onPressed: _login, child: const Text('دخول')),
          ],
        ),
      ),
    );
  }
}

// شاشة المنتجات
class ProductListPage extends StatelessWidget {
  final Database database;
  const ProductListPage({super.key, required this.database});

  Future<List<Map<String, dynamic>>> getProducts() async {
    return await database.query('products');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('المنتجات'),
        actions: [
          IconButton(
            icon: const Icon(Icons.shopping_cart),
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => CartPage(database: database)),
            ),
          )
        ],
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: getProducts(),
        builder: (context, snapshot) {
          if (!snapshot.hasData) return const Center(child: CircularProgressIndicator());
          final products = snapshot.data!;
          return ListView.builder(
            itemCount: products.length,
            itemBuilder: (context, index) {
              final product = products[index];
              return ListTile(
                title: Text(product['name']),
                subtitle: Text('السعر: \$${product['price']}'),
                trailing: const Icon(Icons.arrow_forward_ios),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => ProductDetailPage(database: database, product: product),
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

// صفحة تفاصيل المنتج
class ProductDetailPage extends StatelessWidget {
  final Database database;
  final Map<String, dynamic> product;
  const ProductDetailPage({super.key, required this.database, required this.product});

  Future<void> addToCart() async {
    final existing = await database.query('cart', where: 'productId=?', whereArgs: [product['id']]);
    if (existing.isEmpty) {
      await database.insert('cart', {'productId': product['id'], 'quantity': 1});
    } else {
      int newQty = existing.first['quantity'] + 1;
      await database.update('cart', {'quantity': newQty}, where: 'productId=?', whereArgs: [product['id']]);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(product['name'])),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('السعر: \$${product['price']}', style: const TextStyle(fontSize: 20)),
            const SizedBox(height: 20),
            ElevatedButton(
              onPressed: () async {
                await addToCart();
                ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تمت الإضافة إلى السلة')));
              },
              child: const Text('أضف إلى السلة'),
            ),
          ],
        ),
      ),
    );
  }
}

// شاشة السلة / الدفع
class CartPage extends StatelessWidget {
  final Database database;
  const CartPage({super.key, required this.database});

  Future<List<Map<String, dynamic>>> getCartItems() async {
    return await database.rawQuery('SELECT c.id, p.name, p.price, c.quantity FROM cart c JOIN products p ON c.productId = p.id');
  }

  double getTotal(List<Map<String, dynamic>> items) {
    double total = 0;
    for (var item in items) {
      total += item['price'] * item['quantity'];
    }
    return total;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('سلة المشتريات')),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: getCartItems(),
        builder: (context, snapshot) {
          if (!snapshot.hasData) return const Center(child: CircularProgressIndicator());
          final items = snapshot.data!;
          if (items.isEmpty) return const Center(child: Text('السلة فارغة'));

          return Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                Expanded(
                  child: ListView.builder(
                    itemCount: items.length,
                    itemBuilder: (context, index) {
                      final item = items[index];
                      return Card(
                        child: ListTile(
                          title: Text(item['name']),
                          subtitle: Text('السعر: \$${item['price']} x ${item['quantity']}'),
                        ),
                      );
                    },
                  ),
                ),
                Text('الإجمالي: \$${getTotal(items)}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                const SizedBox(height: 20),
                ElevatedButton(
                  onPressed: () {
                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text("تم تنفيذ الدفع (وهمياً)")));
                  },
                  child: const Text('تأكيد الدفع'),
                )
              ],
            ),
          );
        },
      ),
    );
  }
}