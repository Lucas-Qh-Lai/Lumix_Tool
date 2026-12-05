"""Inspect the S5's current USB configuration without claiming any interface.

Requires pyusb and libusb-package. No camera plugin or SD-card reader required.
Exit codes: 0 = imaging interface advertised, 1 = absent, 2 = inconclusive.
"""

import sys

import libusb_package
import usb.core
import usb.util


PANASONIC = 0x04DA
LUMIXTOOL_SERVICE = 0x2370


def main():
    cameras = list(libusb_package.find(find_all=True, idVendor=PANASONIC))
    matches = [camera for camera in cameras if camera.idProduct == LUMIXTOOL_SERVICE]
    if len(matches) != 1:
        print("INCONCLUSIVE: expected one LumixTool service-mode device (04da:2370).")
        print("Panasonic USB IDs:", [f"04da:{c.idProduct:04x}" for c in cameras])
        return 2

    camera = matches[0]
    try:
        config = camera.get_active_configuration()
        print(f"04da:2370, active USB configuration {config.bConfigurationValue}")
        imaging = False
        for interface in config:
            signature = (interface.bInterfaceClass, interface.bInterfaceSubClass,
                         interface.bInterfaceProtocol)
            print(f"interface {interface.bInterfaceNumber} alt {interface.bAlternateSetting}: "
                  + "/".join(f"{field:02x}" for field in signature))
            if signature == (0x06, 0x01, 0x01):
                imaging = True
        if imaging:
            print("PTP imaging interface advertised. Upload support and card writes remain untested.")
            return 0
        print("No standard PTP imaging interface advertised in the active configuration.")
        print("This does not determine any vendor-specific file transfer capability.")
        return 1
    finally:
        usb.util.dispose_resources(camera)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except usb.core.USBError as error:
        print(f"INCONCLUSIVE: could not inspect the current configuration: {error}", file=sys.stderr)
        sys.exit(2)
