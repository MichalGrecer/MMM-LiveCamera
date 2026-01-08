# MMM-LiveCamera

`MMM-LiveCamera` is a  Photobooth module for MagicMirror². It captures high-resolution photos, applies custom branding templates (borders and logos), and provides a workflow for physical printing and automatic Google Drive uploads.

## Features

* **High-Resolution Capture:** Utilizes rpicam-still to take high-quality photos directly from the Raspberry Pi camera.
* **Visual Countdown:** Displays a large, customizable on-screen countdown before the shutter fires.
* **Automated Templates:** Uses ImageMagick to automatically apply borders and overlay logos onto the photos.
* **Google Drive Integration:** Automatically uploads the final branded image to a specified Google Drive folder.
* **Print Confirmation:** Includes a state-machine workflow that asks the user if they want to print the photo before finalizing.
* **Smart Cleanup:** Automatically deletes local raw and temporary files after a successful upload to preserve SD card space.

### Prerequisites

This module relies on several system-level tools that must be installed on your Raspberry Pi:

1. **rpicam-apps:** For camera control.
2. **ImageMagick:** For image processing and template application.
3. **CUPS:** If you plan to use the printing feature.

```bash
sudo apt update
sudo apt install imagemagick libcamera-apps-lite cups
```

---

## Installation

1. Navigate to your MagicMirror `modules` directory:
   ```bash
   cd ~/MagicMirror/modules
   ```

2. Clone this repository:
    ```bash
    git clone https://github.com/MichalGrecer/MMM-LiveCamera.git
    ```

3. Enter the module directory:
    ```bash
    cd MMM-LiveCamera
    npm install
    ```
This will install the required `googleapis`, `google-auth-library`, and `@google-cloud/local-auth` packages.

## Google Drive Setup

To enable cloud uploads, you must provide your own Google API credentials:

1. Create a project in the Google Cloud Console.
2. Enable the **Google Drive API**.
3. Create **OAuth 2.0 Client IDs** and download the resulting JSON file.
4. Rename the file to `credentials.json` and place it in the `MMM-LiveCamera` root folder.
5. Run the authorization script:
```bash
npm run authorize
```
6. Follow the instructions in your terminal to log in and generate the `token.json` file.

## Configuration

Add the module to your `config.js` file. Note that your MagicMirror resolution is set to **1120x720**, but you can capture photos at much higher resolutions:

```javascript
{
    module: "MMM-LiveCamera",
    config: {
        photo_width: 4608, //
        photo_height: 2592, //
        countdownSeconds: 10, // in [s]
        googleDriveFolderId: "YOUR_DRIVE_FOLDER_ID", //
        printerName: "YOUR_PRINTER_NAME", //
           template: {
                enabled: true,            // Enable branding
                border_color: "white",    // Color of the outer frame
                border_width: 50,         // Thickness of the frame in pixels
                logo_path: "modules/MMM-LiveCamera/FBID_MG.png", // Path to your logo
                logo_position: "southeast", // Where to place the logo
                logo_margin: 20           // Offset from the edges
            }
        }
    },
```


## Configuration Options

| Option | Description | Default |
| :--- | :--- | :--- | 
| `photo_width` | Width of the captured image. | `4608` |
| `photo_height` | Height of the captured image. | `2592` |
| `countdownSeconds` | Seconds to wait before taking the photo. | `10` |
| `googleDriveFolderId` | The ID of the folder where photos will be uploaded. | `null` |
| `printerName` | The system name of your printer for `lp` commands. | `null` |

## Template Options

| Option | Description | Default |
| :--- | :--- | :--- |
| `enabled` | Set to true to apply the border and logo; false to save raw photos only. | `true` |
| `border_color` | The color of the frame around the photo (e.g., "white", "black", "#FFFFFF"). | `"white"` |
| `border_width` | The thickness of the border in pixels. | `50` |
| `logo_path` | The local path to your logo file (e.g., modules/MMM-LiveCamera/logo.png). | `"..."` |
| `logo_position` | Position of the logo using ImageMagick gravity (e.g., center, southeast, northwest). | `"southeast"` |
| `logo_margin` | The distance (offset) of the logo from the border edges in pixels. | `20` |

## Usage

1. Triggering: Send a notification START_PHOTO to the module (e.g., via a gesture sensor or [button](https://github.com/MichalGrecer/MMM-ButtonListener).
2. Countdown: The screen will display a countdown and then "Uśmiech!".
3. Confirmation: After the photo is processed, a message appears asking if you want to print. Send START_PHOTO again to confirm.
4. Finalizing: The module will upload the photo to Drive and reset to IDLE.
