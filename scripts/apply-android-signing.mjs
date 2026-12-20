// Release signing + shrinker rules for a section app's generated Android project (src-tauri/gen is not committed).
// The upload key lives OUTSIDE the repo: ~/.convertflow-keys/<flavor>/{upload.jks,keystore.properties}.
// usage: node scripts/apply-android-signing.mjs units
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const flavor = process.argv[2];
if (!flavor) { console.error('usage: apply-android-signing.mjs <flavor>'); process.exit(1); }
const app = join('src-tauri', 'gen', 'android', 'app'), gradle = join(app, 'build.gradle.kts');
let g = readFileSync(gradle, 'utf8');

if (!g.includes('convertflow-keys')) {
  g = g.replace('val tauriProperties =', `// Upload key for Google Play (kept outside the repo).
val keystoreProps = Properties().apply {
    val f = File(System.getProperty("user.home"), ".convertflow-keys/${flavor}/keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

val tauriProperties =`);
  g = g.replace('    buildTypes {', `    signingConfigs {
        create("release") {
            if (keystoreProps.isNotEmpty()) {
                keyAlias = keystoreProps["keyAlias"] as String
                keyPassword = keystoreProps["keyPassword"] as String
                storeFile = file(keystoreProps["storeFile"] as String)
                storePassword = keystoreProps["storePassword"] as String
            }
        }
    }
    buildTypes {`);
  g = g.replace('        getByName("release") {\n', '        getByName("release") {\n            if (keystoreProps.isNotEmpty()) signingConfig = signingConfigs.getByName("release")\n');
  writeFileSync(gradle, g);
}

// The page calls these Kotlin methods by name, so the code shrinker must keep them.
const rules = join(app, 'proguard-rules.pro');
const keep = '-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }\n';
if (!existsSync(rules) || !readFileSync(rules, 'utf8').includes('JavascriptInterface')) appendFileSync(rules, keep);
console.log(`signing + shrinker rules applied for ${flavor}`);
