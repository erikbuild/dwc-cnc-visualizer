#!/usr/bin/env bash
# ABOUTME: Builds the CNC Visualizer plugin by injecting it into DWC's source tree.
# ABOUTME: Clones DWC, symlinks plugin source, builds, extracts the plugin ZIP.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
PLUGIN_ID="CNCVisualizer"
DWC_VERSION="${DWC_VERSION:-v3.6.2}"
BUILD_DIR="$PROJECT_DIR/.build"
DWC_DIR="$BUILD_DIR/DuetWebControl"
OUTPUT_ZIP="$PROJECT_DIR/dist/$PLUGIN_ID.zip"

echo "=== DWC CNC Visualizer Build ==="
echo "Plugin ID: $PLUGIN_ID"
echo "DWC version: $DWC_VERSION"

# Clone or update DWC
if [ -d "$DWC_DIR" ]; then
  echo "Using existing DWC clone at $DWC_DIR"
  cd "$DWC_DIR"
  git checkout "$DWC_VERSION" --quiet 2>/dev/null || git checkout "origin/$DWC_VERSION" --quiet
else
  echo "Cloning DWC $DWC_VERSION..."
  mkdir -p "$BUILD_DIR"
  git clone --depth 1 --branch "$DWC_VERSION" https://github.com/Duet3D/DuetWebControl.git "$DWC_DIR"
fi

cd "$DWC_DIR"

# Install DWC dependencies if needed
if [ ! -d "node_modules" ]; then
  echo "Installing DWC dependencies..."
  npm ci
fi

# Symlink our plugin source into DWC's plugins directory
PLUGIN_DIR="$DWC_DIR/src/plugins/$PLUGIN_ID"
if [ -L "$PLUGIN_DIR" ]; then
  rm "$PLUGIN_DIR"
elif [ -d "$PLUGIN_DIR" ]; then
  rm -rf "$PLUGIN_DIR"
fi
ln -s "$PROJECT_DIR/src" "$PLUGIN_DIR"
echo "Symlinked plugin source: $PLUGIN_DIR -> $PROJECT_DIR/src"

# Register the plugin in DWC's plugin index if not already present
IMPORTS_FILE="$DWC_DIR/src/plugins/imports.ts"
if ! grep -q "$PLUGIN_ID" "$IMPORTS_FILE" 2>/dev/null; then
  echo "Registering plugin in DWC imports..."
  # Use python to insert before the closing ]);
  python3 -c "
import sys
with open('$IMPORTS_FILE', 'r') as f:
    content = f.read()
entry = '''
\t{
        id: \"$PLUGIN_ID\",
        name: \"CNC Toolpath Visualizer\",
        author: \"Erik Reynolds\",
        version: \"1.0.0\",
        loadDwcResources: () => import(
            /* webpackChunkName: \"$PLUGIN_ID\" */
            \"./$PLUGIN_ID/index\"
        )
    },'''
content = content.replace('\\n]);', entry + '\\n]);')
with open('$IMPORTS_FILE', 'w') as f:
    f.write(content)
"
fi

# Build DWC (which now includes our plugin)
echo "Building DWC with plugin..."
npm run build

# Extract plugin chunk and package as ZIP
echo "Packaging plugin..."
mkdir -p "$PROJECT_DIR/dist"
rm -f "$OUTPUT_ZIP"

# Create a temp directory for the ZIP contents
STAGING_DIR="$(mktemp -d)"
cp "$PROJECT_DIR/plugin.json" "$STAGING_DIR/"
mkdir -p "$STAGING_DIR/dwc"

# Copy plugin chunks (JS files matching our chunk name)
cp "$DWC_DIR/dist/js/$PLUGIN_ID"*.js "$STAGING_DIR/dwc/" 2>/dev/null || true
cp "$DWC_DIR/dist/js/$PLUGIN_ID"*.js.map "$STAGING_DIR/dwc/" 2>/dev/null || true
cp "$DWC_DIR/dist/css/$PLUGIN_ID"*.css "$STAGING_DIR/dwc/" 2>/dev/null || true

# Create ZIP
cd "$STAGING_DIR"
zip -r "$OUTPUT_ZIP" .
cd "$PROJECT_DIR"
rm -rf "$STAGING_DIR"

echo ""
echo "=== Build complete ==="
echo "Plugin ZIP: $OUTPUT_ZIP"
echo "Install via DWC Settings -> Plugins -> Install Plugin"
