#!/bin/bash
# Install the AE Claude Bridge CEP extension by creating a symlink
# in the system-wide CEP extensions directory.

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
CEP_SRC="$PROJECT_DIR/cep"
CEP_DEST="/Library/Application Support/Adobe/CEP/extensions/com.aftereffects.claude"

echo "Installing AE Claude Bridge CEP extension..."
echo "  Source: $CEP_SRC"
echo "  Destination: $CEP_DEST"

# Create extensions directory if needed
sudo mkdir -p "/Library/Application Support/Adobe/CEP/extensions"

# Remove existing symlink/directory
if [ -L "$CEP_DEST" ] || [ -d "$CEP_DEST" ]; then
    echo "  Removing existing installation..."
    sudo rm -rf "$CEP_DEST"
fi

# Create symlink
sudo ln -sf "$CEP_SRC" "$CEP_DEST"

echo ""
echo "CEP extension installed successfully!"
echo ""
echo "Next steps:"
echo "  1. Run: bash scripts/enable-debug.sh"
echo "  2. In After Effects: Preferences > Scripting & Expressions > enable 'Allow Scripts to Write Files and Access Network'"
echo "  3. Restart After Effects"
echo "  4. Open Window > Extensions > AE Claude Bridge"
