package br.mg.cbmmg.sao7.canelas.estoque;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "CsvExport")
public class CsvExportPlugin extends Plugin {
    @PluginMethod
    public void saveCsv(PluginCall call) {
        String csv = call.getString("csv");
        String filename = call.getString("filename");
        if (csv == null || filename == null || filename.trim().isEmpty()) {
            call.reject("O conteúdo e o nome do arquivo são obrigatórios.");
            return;
        }

        String safeFilename = filename.replaceAll("[^A-Za-z0-9._-]", "_");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("text/csv");
        intent.putExtra(Intent.EXTRA_TITLE, safeFilename);
        startActivityForResult(call, intent, "handleSaveCsvResult");
    }

    @ActivityCallback
    private void handleSaveCsvResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject response = new JSObject();
            response.put("cancelled", true);
            call.resolve(response);
            return;
        }

        Uri uri = result.getData().getData();
        String csv = call.getString("csv");
        if (uri == null || csv == null) {
            call.reject("Não foi possível acessar o arquivo selecionado.");
            return;
        }

        OutputStream output;
        try {
            output = getContext().getContentResolver().openOutputStream(uri);
        } catch (IOException error) {
            call.reject("Não foi possível abrir o arquivo selecionado.", error);
            return;
        }
        if (output == null) {
            call.reject("Não foi possível abrir o arquivo selecionado.");
            return;
        }

        try (OutputStream stream = output;
                OutputStreamWriter writer = new OutputStreamWriter(stream, StandardCharsets.UTF_8)) {
            writer.write(csv);
            writer.flush();
            JSObject response = new JSObject();
            response.put("saved", true);
            call.resolve(response);
        } catch (IOException error) {
            call.reject("Não foi possível salvar o CSV.", error);
        }
    }
}
