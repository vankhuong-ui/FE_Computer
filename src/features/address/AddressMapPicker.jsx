import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { mountAddressMapPicker } from '../../lib/address-map-picker.js';

export const AddressMapPicker = forwardRef(function AddressMapPicker({ initialValue }, ref) {
    const rootRef = useRef(null);
    const addrInputRef = useRef(null);
    const latInputRef = useRef(null);
    const lngInputRef = useRef(null);
    const instanceRef = useRef(null);

    useEffect(() => {
        if (!rootRef.current) return undefined;
        const instance = mountAddressMapPicker({
            root: rootRef.current,
            addressInput: addrInputRef.current,
            latitudeInput: latInputRef.current,
            longitudeInput: lngInputRef.current
        });
        instanceRef.current = instance;
        if (initialValue) {
            instance.setAddressAndLocation(
                initialValue.address || '',
                initialValue.latitude ?? null,
                initialValue.longitude ?? null
            );
        }
        return () => {
            instanceRef.current?.destroy?.();
            instanceRef.current = null;
            if (rootRef.current) rootRef.current.innerHTML = '';
        };
    }, []);

    useImperativeHandle(ref, () => ({
        validate() {
            if (!instanceRef.current) return { valid: false, message: 'Bộ chọn địa chỉ chưa sẵn sàng.' };
            const res = instanceRef.current.validate();
            return {
                ...res,
                latitude: latInputRef.current?.value ? Number(latInputRef.current.value) : null,
                longitude: lngInputRef.current?.value ? Number(lngInputRef.current.value) : null
            };
        },
        reset() {
            instanceRef.current?.reset();
        },
        setAddressAndLocation(address, lat, lng) {
            instanceRef.current?.setAddressAndLocation(address || '', lat ?? null, lng ?? null);
        }
    }), []);

    return (
        <div>
            <input type="hidden" ref={addrInputRef} />
            <input type="hidden" ref={latInputRef} />
            <input type="hidden" ref={lngInputRef} />
            <div ref={rootRef} className="address-map-picker" />
        </div>
    );
});
