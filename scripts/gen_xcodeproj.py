#!/usr/bin/env python3
"""EightBitHub.xcodeproj を 作る (XcodeGen が ない Mac でも xcodebuild で ビルド できる ように)。

使い方: python3 scripts/gen_xcodeproj.py   (8bithub_ios/ の 中で。ファイルを 足したら もう 一度)
EightBitHub/*.swift と Info.plist、Assets.xcassets、PrivacyInfo.xcprivacy、
Site/ (サイトの 写し。フォルダの まま アプリに 入れる) を 入れる。
"""
import hashlib, os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.join(ROOT, "EightBitHub")
NAME = "EightBitHub"
BUNDLE_ID = "net.satoru.8bithub"
TEAM = "99NFJH4MCR"
VERSION = os.environ.get("HUB_IOS_VERSION", "1.0.0")
BUILD = os.environ.get("HUB_IOS_BUILD", "1")   # App Store に 上げる たびに 増やす (Codemagic では ビルド番号を 入れる)

def uid(*parts):
    return hashlib.md5("/".join(parts).encode()).hexdigest()[:24].upper()

objs = []
def add(i, body): objs.append((i, body))
def lst(ids): return "(" + "".join(f"{i}, " for i in ids) + ")"

app_files = sorted(os.path.basename(p) for p in glob.glob(os.path.join(APP_DIR, "*.swift")))
refs, src_builds, res_builds = [], [], []
for f in app_files:
    r, b = uid("ref", f), uid("build", f)
    add(r, f'{{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = "{f}"; sourceTree = "<group>"; }}')
    add(b, f'{{isa = PBXBuildFile; fileRef = {r}; }}')
    refs.append(r); src_builds.append(b)
plist = uid("plist")
add(plist, '{isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = Info.plist; sourceTree = "<group>"; }')
refs.append(plist)
for path, ftype in [("Assets.xcassets", "folder.assetcatalog"), ("PrivacyInfo.xcprivacy", "text.xml"), ("Site", "folder")]:
    if os.path.exists(os.path.join(APP_DIR, path)):
        r, b = uid("res", path), uid("resbuild", path)
        add(r, f'{{isa = PBXFileReference; lastKnownFileType = {ftype}; path = {path}; sourceTree = "<group>"; }}')
        add(b, f'{{isa = PBXBuildFile; fileRef = {r}; }}')
        refs.append(r); res_builds.append(b)

product = uid("product")
add(product, f'{{isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = {NAME}.app; sourceTree = BUILT_PRODUCTS_DIR; }}')
g_main, g_app, g_products = uid("gmain"), uid("gapp"), uid("gproducts")
add(g_app, f'{{isa = PBXGroup; children = {lst(refs)}; path = {NAME}; sourceTree = "<group>"; }}')
add(g_products, f'{{isa = PBXGroup; children = {lst([product])}; name = Products; sourceTree = "<group>"; }}')
add(g_main, f'{{isa = PBXGroup; children = {lst([g_app, g_products])}; sourceTree = "<group>"; }}')

p_src, p_fw, p_res = uid("srcphase"), uid("fwphase"), uid("resphase")
add(p_src, f'{{isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = {lst(src_builds)}; runOnlyForDeploymentPostprocessing = 0; }}')
add(p_fw, '{isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; }')
add(p_res, f'{{isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = {lst(res_builds)}; runOnlyForDeploymentPostprocessing = 0; }}')

def settings(d): return "{" + " ".join(f"{k} = {v};" for k, v in d.items()) + "}"
common = {"ALWAYS_SEARCH_USER_PATHS": "NO", "CLANG_ENABLE_MODULES": "YES", "IPHONEOS_DEPLOYMENT_TARGET": os.environ.get("HUB_IOS_MIN", "16.0"),
          "SDKROOT": "iphoneos", "SWIFT_VERSION": "5.0", "TARGETED_DEVICE_FAMILY": '"1,2"'}
proj_cfg = {
    "Debug": dict(common, DEBUG_INFORMATION_FORMAT="dwarf", ONLY_ACTIVE_ARCH="YES", SWIFT_OPTIMIZATION_LEVEL='"-Onone"',
                  SWIFT_ACTIVE_COMPILATION_CONDITIONS="DEBUG", GCC_OPTIMIZATION_LEVEL="0"),
    "Release": dict(common, DEBUG_INFORMATION_FORMAT='"dwarf-with-dsym"', SWIFT_OPTIMIZATION_LEVEL='"-O"',
                    SWIFT_COMPILATION_MODE="wholemodule", VALIDATE_PRODUCT="YES"),
}
app_set = {
    "PRODUCT_NAME": NAME, "PRODUCT_BUNDLE_IDENTIFIER": BUNDLE_ID, "INFOPLIST_FILE": f"{NAME}/Info.plist",
    "MARKETING_VERSION": VERSION, "CURRENT_PROJECT_VERSION": BUILD, "DEVELOPMENT_TEAM": TEAM, "CODE_SIGN_STYLE": "Automatic",
    '"CODE_SIGN_IDENTITY[sdk=iphonesimulator*]"': '"-"', "LD_RUNPATH_SEARCH_PATHS": '"$(inherited) @executable_path/Frameworks"',
    "ASSETCATALOG_COMPILER_APPICON_NAME": "AppIcon", "ENABLE_BITCODE": "NO",
}
lists = {}
for scope in ["proj", "app"]:
    ids = []
    for name in ["Debug", "Release"]:
        i = uid("cfg", scope, name)
        add(i, f'{{isa = XCBuildConfiguration; buildSettings = {settings(proj_cfg[name] if scope == "proj" else app_set)}; name = {name}; }}')
        ids.append(i)
    lists[scope] = uid("cfglist", scope)
    add(lists[scope], f'{{isa = XCConfigurationList; buildConfigurations = {lst(ids)}; defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; }}')

t_app, proj = uid("tapp"), uid("project")
add(t_app, f'{{isa = PBXNativeTarget; buildConfigurationList = {lists["app"]}; buildPhases = {lst([p_src, p_fw, p_res])}; buildRules = (); dependencies = (); name = {NAME}; productName = {NAME}; productReference = {product}; productType = "com.apple.product-type.application"; }}')
add(proj, f'{{isa = PBXProject; attributes = {{LastSwiftUpdateCheck = 1310; LastUpgradeCheck = 1310; TargetAttributes = {{{t_app} = {{CreatedOnToolsVersion = 13.1; }}; }}; }}; buildConfigurationList = {lists["proj"]}; compatibilityVersion = "Xcode 13.0"; developmentRegion = ja; hasScannedForEncodings = 0; knownRegions = (ja, en, Base, ); mainGroup = {g_main}; productRefGroup = {g_products}; projectDirPath = ""; projectRoot = ""; targets = {lst([t_app])}; }}')

text = "// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {\n\t};\n\tobjectVersion = 55;\n\tobjects = {\n"
for i, body in sorted(objs):
    text += f"\t\t{i} = {body};\n"
text += f"\t}};\n\trootObject = {proj};\n}}\n"
out = os.path.join(ROOT, f"{NAME}.xcodeproj")
os.makedirs(os.path.join(out, "xcshareddata", "xcschemes"), exist_ok=True)
open(os.path.join(out, "project.pbxproj"), "w").write(text)
ref = f'<BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "{t_app}" BuildableName = "{NAME}.app" BlueprintName = "{NAME}" ReferencedContainer = "container:{NAME}.xcodeproj"></BuildableReference>'
open(os.path.join(out, "xcshareddata", "xcschemes", f"{NAME}.xcscheme"), "w").write(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion = "1310" version = "1.3">
   <BuildAction parallelizeBuildables = "YES" buildImplicitDependencies = "YES">
      <BuildActionEntries>
         <BuildActionEntry buildForTesting = "YES" buildForRunning = "YES" buildForProfiling = "YES" buildForArchiving = "YES" buildForAnalyzing = "YES">
            {ref}
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <LaunchAction buildConfiguration = "Debug" launchStyle = "0" useCustomWorkingDirectory = "NO" ignoresPersistentStateOnLaunch = "NO" debugDocumentVersioning = "YES" allowLocationSimulation = "YES">
      <BuildableProductRunnable runnableDebuggingMode = "0">
         {ref}
      </BuildableProductRunnable>
   </LaunchAction>
   <ArchiveAction buildConfiguration = "Release" revealArchiveInOrganizer = "YES"></ArchiveAction>
</Scheme>
''')
print(f"wrote {out} ({len(app_files)} swift files)")
